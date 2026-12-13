#!/usr/bin/env python3
"""Build the expanded fitting peer set for Solana Perps Radar.

Sources (all fresh, 3 Dec 2026 evening UTC):
  - /tmp/llama-protocols-20261203.json : DeFiLlama /api/protocols (9,171 rows)
  - /tmp/cg-extras.json               : CoinGecko /coins/markets (9 ids)
  - snapshot.json (project)           : verified mcap + TGE listed_at for the
                                         9 perps peers, used where DeFiLlama has none

Rules (documented, no invented numbers):
  - chains include Solana; category != CEX; total TVL > 0 (the token's
    mcap reflects the whole protocol, so the ratio is mcap / total TVL)
  - TVL >= $100,000 (the snapshot's own floor): tiny-TVL venues have
    degenerate ratios (Parcl $5.4K TVL vs $4M mcap = x750) that would
    distort the fit; the floor matches the snapshot's watchlist floor
  - mcap: DeFiLlama mcap when present, else fresh CoinGecko mcap for the
    9 verified extras, else the snapshot's verified mcap for snapshot peers
  - mcap must be > 0; rows with mcap 0 / null are dropped (PYTH tvl 0,
    SLND mcap 0, SANCTUM mcap null)
  - listed_at: snapshot TGE date when verified (5 peers), else DeFiLlama
    listedAt (unix -> YYYY-MM-DD, "first tracked by DeFiLlama"), else null
  - token_status: 'sunset' for the known sunset slugs, else 'live'
  - dedupe by gecko_id (keep the highest Solana TVL); rows without a
    gecko_id are kept as separate rows (distinct tokens, per the model)
"""
import json, math
from datetime import datetime, timezone

ROOT = '/home/hatch/workspace/solana-perps-pred/token-radar-solana'
fresh = json.load(open('/tmp/llama-protocols-20261203.json'))
cg = {c['id']: c.get('market_cap') for c in json.load(open('/tmp/cg-extras.json'))}
snap = json.load(open(f'{ROOT}/data/snapshot.json'))
snap_by_slug = {p['slug']: p for p in snap['protocols']}

# CoinGecko id -> fresh slug (verified extras); inverted below for lookup by slug
CG_SLUG = {
    'jupiter-exchange-solana': 'jupiter-perpetual-exchange',
    'raydium': 'raydium-amm',
    'kamino': 'kamino-lend',
    'jito-governance-token': 'jito-liquid-staking',
    'meteora': 'meteora-dlmm',
    'orca': 'orca-dex',
    'marinade': 'marinade-liquid-staking',
    'drift-protocol': 'drift-trade',
    'pyth-network': 'pyth-network',
}
CG_BY_SLUG = {slug: gid for gid, slug in CG_SLUG.items()}
SUNSET = {'flashtrade', 'adrena-protocol', 'zeta', 'mango-markets-v4-perps',
          'mango-markets-v3', 'mango-markets', 'zeta-markets'}

def sol_tvl(p):
    # Total TVL (the protocol's scale). The token's mcap reflects the whole
    # protocol, so the ratio must be mcap / total TVL — not the Solana slice
    # (that would overstate the ratio for multi-chain protocols).
    return p.get('tvl')

def listed_date(unix):
    if not unix:
        return None
    try:
        return datetime.fromtimestamp(unix, tz=timezone.utc).strftime('%Y-%m-%d')
    except (ValueError, OSError, OverflowError):
        return None

rows = []
dropped = []
for p in fresh:
    chains = p.get('chains') or []
    if 'Solana' not in chains:
        continue
    if p.get('category') == 'CEX':
        continue
    slug = p['slug']
    tvl = sol_tvl(p)
    if not isinstance(tvl, (int, float)) or tvl < 100_000:
        dropped.append((slug, 'TVL below $100K floor'))
        continue
    # mcap precedence: DeFiLlama -> CoinGecko extra (by slug) -> snapshot verified
    mcap = p.get('mcap')
    mcap_src = 'defillama'
    if not (isinstance(mcap, (int, float)) and mcap > 0):
        gid = CG_BY_SLUG.get(slug)
        if gid and cg.get(gid):
            mcap, mcap_src = cg[gid], 'coingecko'
        elif slug in snap_by_slug and (snap_by_slug[slug].get('mcap_usd') or 0) > 0:
            mcap, mcap_src = snap_by_slug[slug]['mcap_usd'], 'snapshot-verified'
    if not (isinstance(mcap, (int, float)) and mcap > 0):
        dropped.append((slug, 'no mcap'))
        continue
    # listed_at: snapshot TGE when verified, else DeFiLlama listedAt
    sp = snap_by_slug.get(slug)
    listed_at = sp.get('listed_at') if sp and sp.get('listed_at') else listed_date(p.get('listedAt'))
    rows.append({
        'slug': slug,
        'name': p.get('name') or slug,
        'category': p.get('category'),
        'chains': chains,
        'tvl_usd': tvl,
        'change_7d': p.get('change_7d') if isinstance(p.get('change_7d'), (int, float)) else None,
        'mcap_usd': mcap,
        'listed_at': listed_at,
        'gecko_id': p.get('gecko_id'),
        'symbol': p.get('symbol'),
        'venue_url': None,
        'funding_rate_pct_8h': None,
        'open_interest_usd': None,
        'fees_24h_usd': None,
        'points_program': None,
        'token_status': 'sunset' if slug in SUNSET else 'live',
        'mcap_source': mcap_src,
        'listed_at_source': 'snapshot-tge' if (sp and sp.get('listed_at')) else ('defillama-listedAt' if p.get('listedAt') else 'unknown'),
    })

# dedupe by gecko_id (keep highest Solana TVL); no-gecko rows stay separate
by_token = {}
singles = []
for r in rows:
    g = r.get('gecko_id')
    if not g:
        singles.append(r)
        continue
    prev = by_token.get(g)
    if prev is None or r['tvl_usd'] > prev['tvl_usd']:
        by_token[g] = r
out = sorted([*by_token.values(), *singles], key=lambda r: -r['tvl_usd'])
# drop sunset from the FIT set (kept in the file? no — the model excludes
# sunset anyway; keep them out of the file so the file IS the fit set)
fit = [r for r in out if r['token_status'] != 'sunset']
sunset_rows = [r for r in out if r['token_status'] == 'sunset']

doc = {
    'as_of': '2026-12-03',
    'source': 'DeFiLlama /api/protocols (fresh) + CoinGecko /coins/markets (fresh) + snapshot verified mcaps/TGE dates',
    'note': 'Fitting peer set: every Solana protocol with a live token, Solana TVL > 0 and mcap > 0, deduped by token, CEX and sunset excluded. listed_at is the verified TGE date where the snapshot has one, else the DeFiLlama first-tracked date (listedAt). mcap_source says which source each mcap came from.',
    'count': len(fit),
    'count_before_dedupe': len(rows),
    'sunset_excluded': [r['slug'] for r in sunset_rows],
    'dropped_no_tvl_or_mcap': len(dropped),
    'peers': fit,
}
with open(f'{ROOT}/data/peers-expanded.json', 'w') as f:
    json.dump(doc, f, indent=1)
print('fit peers:', len(fit), '| before dedupe:', len(rows), '| sunset excluded:', [r['slug'] for r in sunset_rows])
print('with listed_at:', sum(1 for r in fit if r['listed_at']), '| with change_7d:', sum(1 for r in fit if r['change_7d'] is not None))
print('mcap sources:', {s: sum(1 for r in fit if r['mcap_source'] == s) for s in set(r['mcap_source'] for r in fit)})
print('categories:', {c: sum(1 for r in fit if r['category'] == c) for c in sorted(set(r['category'] for r in fit))})
ratios = sorted(math.log(r['mcap_usd'] / r['tvl_usd']) for r in fit)
n = len(ratios)
print('median log-ratio:', round(ratios[n // 2], 3), '= x', round(math.exp(ratios[n // 2]), 2))
print('Derivatives peers:', [r['slug'] for r in fit if r['category'] == 'Derivatives'])
print('Prediction Market peers:', [r['slug'] for r in fit if r['category'] == 'Prediction Market'])
