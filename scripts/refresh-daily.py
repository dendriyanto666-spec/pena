#!/usr/bin/env python3
"""Pena — daily board refresh (24 h).

Re-fetches the moving numbers for the 49 venues in data/snapshot.json
(TVL + 7-day change from DeFiLlama, mcap from CoinGecko free API, fees
from DeFiLlama, open interest from CoinGecko derivatives), rebuilds the
board with the model builder, copies the outputs to data/ + web/, pushes
them to the pena repo, and restarts the Telegram bot on the fresh board.

Rules (do not break them):
  - Only the moving fields are updated: tvl_usd, change_7d, mcap_usd,
    fees_24h_usd, funding_rate_pct_8h, open_interest_usd.
  - NEVER touch verified metadata: listed_at, token_status, gecko_id,
    symbol, notes, watchlist, floor_usd, venue_url, points_program,
    category, chains, name, slug. NEVER add or remove a venue.
  - NEVER fill symbol/gecko_id/mcap from DeFiLlama for a pre-token venue
    (DeFiLlama's symbol is "-" placeholder; defect #6 lesson). mcap is
    refreshed ONLY where the snapshot already has a gecko_id (CoinGecko),
    plus PRDT (token_no_cg) whose mcap comes from DeFiLlama only.
  - Funding rate is NOT refreshable: CoinGecko's derivatives endpoint no
    longer returns tickers, so the funding median cannot be computed.
    funding_rate_pct_8h keeps its old value; this is recorded, not faked.
  - Any fetch that fails (rate-limit, 400, timeout) keeps the old value
    for that field and is logged. A failed source never fails the whole
    refresh. If NOTHING changed, the rebuild + push are skipped.
  - No API key is used anywhere. CoinGecko is the free tier, no key.
    The paid CoinGecko key (deploy/Kaggle only) is never read here.

Usage:
  python3 scripts/refresh-daily.py [--date YYYY-MM-DD] [--no-push] [--no-bot-restart]
  (default date = today, Asia/Jakarta)

Output:
  - data/snapshot.json (updated, backup data/snapshot.json.bak-YYYYMMDD)
  - data/board.json, web/data.js, web/manifest.json (from the builder)
  - scripts/refresh-report-YYYYMMDD.json (machine-readable report)
  - stdout: human-readable summary (top pick, FARM count, verdict changes)

Exit codes: 0 = ok (board refreshed, or nothing changed); 1 = builder
failed or bot restart failed; 2 = push failed (local files are still
updated — push can be retried).
"""
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
WEB = os.path.join(ROOT, 'web')
BOT_DIR = os.path.join(ROOT, 'bot')
OUT = os.path.join(ROOT, 'out')
WIB = timezone(timedelta(hours=7))

LLAMA_PROTOCOLS = 'https://api.llama.fi/protocols'
CG_MARKETS = ('https://api.coingecko.com/api/v3/coins/markets'
              '?vs_currency=usd&ids={ids}&per_page=50&page=1')
CG_DERIV = ('https://api.coingecko.com/api/v3/derivatives/exchanges'
            '?include_tickers=all&per_page=50&page={page}')
CG_BTC = ('https://api.coingecko.com/api/v3/simple/price'
          '?ids=bitcoin&vs_currencies=usd')
LLAMA_FEES = 'https://api.llama.fi/summary/fees/{slug}?dataType=dailyFees'

# CoinGecko derivatives exchange ids for the two venues with OI.
OI_EXCHANGES = {
    'gmx-solana': 'gmx-perpetuals-v2-solana',
    'phoenix-perp': 'phoenix',
}
# Slugs that had a fee number on 3 Dec — only these are re-fetched.
FEE_SLUGS = None  # filled from the snapshot (fees_24h_usd is not None)

# Moving fields only. Anything else in a protocol row is never written.
MOVING = ('tvl_usd', 'change_7d', 'mcap_usd', 'fees_24h_usd',
          'funding_rate_pct_8h', 'open_interest_usd')


def log(msg):
    print(f'[refresh] {msg}', flush=True)


def fetch_json(url, timeout=60, retries=2, backoff=(5, 15)):
    """GET a URL as JSON. Retries on failure; returns None if all fail."""
    last_err = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={
                'User-Agent': 'pena-refresh/1.0 (+https://pena-beta.vercel.app)',
                'Accept': 'application/json',
            })
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            last_err = f'HTTP {e.code}'
            # CoinGecko 429: wait longer before the retry.
            if e.code == 429 and attempt < retries:
                wait = 60
                log(f'  rate-limited (429) on {url[:80]}... waiting {wait}s')
                time.sleep(wait)
                continue
            if attempt < retries:
                time.sleep(backoff[min(attempt, len(backoff) - 1)])
        except Exception as e:  # timeout, DNS, connection reset, bad JSON
            last_err = str(e)[:120]
            if attempt < retries:
                time.sleep(backoff[min(attempt, len(backoff) - 1)])
    log(f'  FAILED {url[:80]}... ({last_err}) — keeping old values')
    return None


def num(v):
    return v if isinstance(v, (int, float)) and v == v else None


def main():
    args = sys.argv[1:]
    do_push = '--no-push' not in args
    do_bot = '--no-bot-restart' not in args
    date_arg = None
    if '--date' in args:
        date_arg = args[args.index('--date') + 1]
    today = date_arg or datetime.now(WIB).strftime('%Y-%m-%d')
    log(f'date {today} (Asia/Jakarta)')

    snap_path = os.path.join(DATA, 'snapshot.json')
    snap = json.load(open(snap_path, encoding='utf-8'))
    old_board = json.load(open(os.path.join(DATA, 'board.json'),
                               encoding='utf-8'))
    old_rows = {r['slug']: r for r in old_board.get('rows', [])}
    protocols = snap['protocols']
    by_slug = {p['slug']: p for p in protocols}
    log(f"snapshot as_of {snap.get('as_of')} — {len(protocols)} protocols")

    changes = []   # (slug, field, old, new)
    notes = []
    sources_ok = {}

    # ---- 1. DeFiLlama /api/protocols: tvl_usd + change_7d (+ mcap for PRDT)
    log('fetch DeFiLlama /api/protocols ...')
    llama = fetch_json(LLAMA_PROTOCOLS, timeout=90)
    if isinstance(llama, list):
        sources_ok['defillama_protocols'] = True
        fresh = {p.get('slug'): p for p in llama if isinstance(p, dict)}
        n_tvl = n_chg = n_mcap = 0
        for slug, p in by_slug.items():
            row = fresh.get(slug)
            if row is None:
                continue
            tvl = num(row.get('tvl'))
            if tvl is not None and tvl != p.get('tvl_usd'):
                changes.append((slug, 'tvl_usd', p.get('tvl_usd'), tvl))
                p['tvl_usd'] = tvl
                n_tvl += 1
            chg = num(row.get('change_7d'))
            if chg is not None and chg != p.get('change_7d'):
                changes.append((slug, 'change_7d', p.get('change_7d'), chg))
                p['change_7d'] = chg
                n_chg += 1
            # PRDT only: mcap comes from DeFiLlama (no CoinGecko listing).
            if p.get('token_status') == 'token_no_cg':
                mc = num(row.get('mcap'))
                if mc is not None and mc > 0 and mc != p.get('mcap_usd'):
                    changes.append((slug, 'mcap_usd', p.get('mcap_usd'), mc))
                    p['mcap_usd'] = mc
                    n_mcap += 1
        log(f'  TVL moved: {n_tvl} | change_7d moved: {n_chg} | PRDT mcap: {n_mcap}')
    else:
        sources_ok['defillama_protocols'] = False
        notes.append('DeFiLlama /api/protocols failed — TVL/change_7d kept old')

    # ---- 2. CoinGecko /coins/markets: mcap where a gecko_id already exists
    gids = sorted({p['gecko_id'] for p in protocols if p.get('gecko_id')})
    log(f'fetch CoinGecko /coins/markets ({len(gids)} ids) ...')
    cg = fetch_json(CG_MARKETS.format(ids=','.join(gids)), timeout=60)
    if isinstance(cg, list):
        sources_ok['coingecko_markets'] = True
        by_id = {c.get('id'): c for c in cg if isinstance(c, dict)}
        n_mcap = 0
        for p in protocols:
            gid = p.get('gecko_id')
            if not gid:
                continue
            coin = by_id.get(gid)
            if coin is None:
                continue  # delisted / not returned: keep old mcap
            mc = num(coin.get('market_cap'))
            if mc is not None and mc > 0 and mc != p.get('mcap_usd'):
                changes.append((p['slug'], 'mcap_usd', p.get('mcap_usd'), mc))
                p['mcap_usd'] = mc
                n_mcap += 1
        log(f'  mcap moved: {n_mcap} (of {len(gids)} ids; '
            f'{len(cg)} coins returned)')
    else:
        sources_ok['coingecko_markets'] = False
        notes.append('CoinGecko /coins/markets failed — mcap kept old')

    # ---- 3. DeFiLlama fees: fees_24h_usd for slugs that had one
    fee_slugs = [p['slug'] for p in protocols
                 if p.get('fees_24h_usd') is not None]
    log(f'fetch DeFiLlama fees ({len(fee_slugs)} slugs) ...')
    n_fee = 0
    fee_failed = []
    for slug in fee_slugs:
        d = fetch_json(LLAMA_FEES.format(slug=slug), timeout=30, retries=1)
        if isinstance(d, dict):
            fee = num(d.get('total24h'))
            if fee is not None and fee != by_slug[slug].get('fees_24h_usd'):
                changes.append((slug, 'fees_24h_usd',
                                by_slug[slug].get('fees_24h_usd'), fee))
                by_slug[slug]['fees_24h_usd'] = fee
                n_fee += 1
        else:
            fee_failed.append(slug)
        time.sleep(0.4)  # be polite to DeFiLlama
    sources_ok['defillama_fees'] = len(fee_failed) < len(fee_slugs)
    log(f'  fees moved: {n_fee}'
        + (f' | failed (kept old): {", ".join(fee_failed)}' if fee_failed else ''))
    if fee_failed:
        notes.append(f"fees fetch failed for: {', '.join(fee_failed)}")

    # ---- 4. CoinGecko derivatives: open interest (GMX + Phoenix only).
    # Funding rate is NOT refreshable (no tickers in the response) — kept old.
    log('fetch CoinGecko derivatives (open interest) ...')
    btc = fetch_json(CG_BTC, timeout=30)
    btc_price = num((btc or {}).get('bitcoin', {}).get('usd'))
    if btc_price:
        oi_ok = 0
        for slug, exch_id in OI_EXCHANGES.items():
            found = None
            for page in (1, 2):
                d = fetch_json(CG_DERIV.format(page=page), timeout=60)
                if not isinstance(d, list):
                    break
                for e in d:
                    if e.get('id') == exch_id:
                        found = e
                        break
                if found is not None:
                    break
                time.sleep(0.5)
            if found is None:
                continue
            oi_btc = num(found.get('open_interest_btc'))
            if oi_btc is None:
                continue
            oi_usd = round(oi_btc * btc_price, 2)
            if oi_usd != by_slug[slug].get('open_interest_usd'):
                changes.append((slug, 'open_interest_usd',
                                by_slug[slug].get('open_interest_usd'), oi_usd))
                by_slug[slug]['open_interest_usd'] = oi_usd
                oi_ok += 1
        sources_ok['coingecko_oi'] = True
        log(f'  OI moved: {oi_ok} (BTC ${btc_price:,.2f})')
    else:
        sources_ok['coingecko_oi'] = False
        notes.append('BTC price fetch failed — open interest kept old')
    notes.append('funding_rate_pct_8h NOT refreshable '
                 '(CoinGecko derivatives returns no tickers) — kept old')

    # ---- 5. Write snapshot (backup first) — only if something changed
    if not changes:
        log('no field changed — nothing to rebuild or push')
        report = {'date': today, 'changed': False, 'changes': [],
                  'sources_ok': sources_ok, 'notes': notes}
        write_report(today, report)
        print('RESULT no-change')
        return 0

    bak = os.path.join(DATA, f'snapshot.json.bak-{today.replace("-", "")}')
    if not os.path.exists(bak):
        shutil.copy2(snap_path, bak)
        log(f'backup: {os.path.basename(bak)}')
    snap['as_of'] = today
    snap['source'] = (f'DeFiLlama /api/protocols + CoinGecko /coins/markets, '
                      f'refreshed {today} (daily refresh)')
    with open(snap_path, 'w', encoding='utf-8') as f:
        json.dump(snap, f, indent=2)
        f.write('\n')
    log(f'snapshot updated: {len(changes)} field changes '
        f'across {len({c[0] for c in changes})} venues')

    # ---- 6. Rebuild the board
    log('run model builder ...')
    r = subprocess.run(
        ['node', 'lib/main.ts', '--input', 'data/snapshot.json',
         '--output', 'out'],
        cwd=ROOT, capture_output=True, text=True, timeout=600)
    sys.stdout.write(r.stdout)
    if r.returncode != 0:
        sys.stderr.write(r.stderr)
        log('BUILDER FAILED — snapshot kept, board NOT updated, NOT pushed')
        write_report(today, {'date': today, 'changed': True,
                             'changes': [[c[0], c[1], c[2], c[3]]
                                         for c in changes],
                             'sources_ok': sources_ok, 'notes': notes,
                             'builder_ok': False,
                             'builder_stderr': r.stderr[-2000:]})
        print('RESULT builder-failed')
        return 1
    new_board = json.load(open(os.path.join(OUT, 'board.json'),
                               encoding='utf-8'))
    new_rows = new_board.get('rows', [])
    if len(new_rows) != 17:
        log(f'BOARD GATE: expected 17 rows, got {len(new_rows)} — NOT shipped')
        write_report(today, {'date': today, 'changed': True,
                             'changes': [[c[0], c[1], c[2], c[3]]
                                         for c in changes],
                             'sources_ok': sources_ok, 'notes': notes,
                             'builder_ok': True, 'board_rows': len(new_rows)})
        print('RESULT board-gate-failed')
        return 1
    new_live = new_board.get('live', [])
    log(f"board rebuilt: {len(new_rows)} rows, {len(new_live)} live")

    # ---- 7. Compare old vs new board
    verdicts = {}
    for r in new_rows:
        verdicts[r.get('verdict')] = verdicts.get(r.get('verdict'), 0) + 1
    top = max(new_rows, key=lambda r: r.get('net_per_hour_usd') or 0)
    old_top = max(old_rows.values(),
                  key=lambda r: r.get('net_per_hour_usd') or 0) if old_rows else None
    verdict_changes = []
    rank_changes = []
    for r in new_rows:
        old = old_rows.get(r['slug'])
        if old is None:
            continue
        if r.get('verdict') != old.get('verdict'):
            verdict_changes.append({'slug': r['slug'], 'name': r.get('name'),
                                    'from': old.get('verdict'),
                                    'to': r.get('verdict')})
        if r.get('rank') != old.get('rank'):
            rank_changes.append({'slug': r['slug'], 'name': r.get('name'),
                                 'from': old.get('rank'), 'to': r.get('rank')})
    summary = json.load(open(os.path.join(OUT, 'summary.json'),
                             encoding='utf-8'))
    log(f"verdicts: {verdicts} | top pick: {top.get('name')} "
        f"${top.get('net_per_hour_usd')}/h")
    if verdict_changes:
        log('verdict changes: ' + '; '.join(
            f"{v['name']} {v['from']}→{v['to']}" for v in verdict_changes))
    if rank_changes:
        log('rank changes: ' + '; '.join(
            f"{v['name']} #{v['from']}→#{v['to']}" for v in rank_changes))

    # ---- 8. Ship outputs
    shutil.copy2(os.path.join(OUT, 'board.json'),
                 os.path.join(DATA, 'board.json'))
    shutil.copy2(os.path.join(OUT, 'data.js'),
                 os.path.join(WEB, 'data.js'))
    shutil.copy2(os.path.join(OUT, 'manifest.json'),
                 os.path.join(WEB, 'manifest.json'))
    log('copied out/board.json → data/board.json, '
        'out/data.js → web/data.js, out/manifest.json → web/manifest.json')

    report = {
        'date': today,
        'changed': True,
        'builder_ok': True,
        'board_rows': len(new_rows),
        'board_checksum': summary.get('board_checksum'),
        'verdicts': verdicts,
        'top_pick': {'name': top.get('name'), 'slug': top.get('slug'),
                     'net_per_hour_usd': top.get('net_per_hour_usd')},
        'old_top_pick': ({'name': old_top.get('name'),
                          'slug': old_top.get('slug'),
                          'net_per_hour_usd': old_top.get('net_per_hour_usd')}
                         if old_top else None),
        'top_pick_changed': bool(old_top and
                                 old_top.get('slug') != top.get('slug')),
        'verdict_changes': verdict_changes,
        'rank_changes': rank_changes,
        'field_changes': len(changes),
        'venues_changed': len({c[0] for c in changes}),
        'changes': [[c[0], c[1], c[2], c[3]] for c in changes],
        'sources_ok': sources_ok,
        'notes': notes,
    }
    write_report(today, report)

    # ---- 9. Push to GitHub
    push_ok = True
    push_sha = None
    if do_push:
        push_ok, push_sha = push_to_github(today)
        report['push_ok'] = push_ok
        report['push_sha'] = push_sha
        write_report(today, report)
        if not push_ok:
            log('PUSH FAILED — local files updated, push can be retried')
            print('RESULT push-failed')
            return 2
    else:
        report['push_ok'] = None
        write_report(today, report)
        log('push skipped (--no-push)')

    # ---- 10. Restart the bot on the fresh board
    bot_ok = True
    if do_bot:
        bot_ok = restart_bot()
        report['bot_restart_ok'] = bot_ok
        write_report(today, report)
        if not bot_ok:
            log('BOT RESTART FAILED — check the bot log')
            print('RESULT bot-restart-failed')
            return 1
    else:
        report['bot_restart_ok'] = None
        write_report(today, report)
        log('bot restart skipped (--no-bot-restart)')

    big = report['top_pick_changed'] or bool(verdict_changes)
    print(f"RESULT ok big_change={str(big).lower()} "
          f"top={top.get('slug')} farm={verdicts.get('FARM', 0)}")
    return 0


def write_report(today, report):
    path = os.path.join(ROOT, 'scripts',
                        f'refresh-report-{today}.json')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=2, ensure_ascii=False)
        f.write('\n')
    log(f'report: scripts/refresh-report-{today}.json')


def push_to_github(today):
    """Push the 4 changed files to SlametKoplingg/pena (main)."""
    files = ['data/snapshot.json', 'data/board.json',
             'web/data.js', 'web/manifest.json']
    paths_file = os.path.join(ROOT, 'scripts', '.push-paths')
    with open(paths_file, 'wb') as f:
        for p in files:
            f.write(p.encode('utf-8') + b'\0')
    log('push to SlametKoplingg/pena (main) ...')
    r = subprocess.run(
        ['/opt/hatch/bin/github', 'push-files',
         '--owner', 'SlametKoplingg', '--repo', 'pena', '--branch', 'main',
         '--message', f'Daily refresh {today}',
         '--source-dir', ROOT, '--paths-file', paths_file],
        capture_output=True, text=True, timeout=300)
    try:
        os.remove(paths_file)
    except OSError:
        pass
    out = r.stdout or ''
    if r.returncode != 0:
        log(f'  push exit {r.returncode}: {(r.stderr or out)[-500:]}')
        return False, None
    try:
        data = json.loads(out)
        text = data['result']['content'][0]['text']
        sha = json.loads(text)['object']['sha']
        log(f'  pushed commit {sha[:8]}')
        return True, sha
    except Exception:
        # Push may have succeeded with an unexpected output shape.
        log(f'  push output unparsed (exit 0): {out[:300]}')
        return True, None


def restart_bot():
    """Restart the Telegram bot so it loads the fresh board.json."""
    log('restart bot ...')
    # Find the running bot process.
    r = subprocess.run(['pgrep', '-f', 'python3 bot.py'],
                       capture_output=True, text=True)
    pids = [p.strip() for p in r.stdout.split() if p.strip()]
    for pid in pids:
        subprocess.run(['kill', pid], capture_output=True)
    if pids:
        log(f'  killed bot PID(s): {", ".join(pids)}')
        for _ in range(10):
            time.sleep(1)
            r = subprocess.run(['pgrep', '-f', 'python3 bot.py'],
                               capture_output=True, text=True)
            if not r.stdout.strip():
                break
        else:
            subprocess.run(['pkill', '-9', '-f', 'python3 bot.py'],
                           capture_output=True)
            time.sleep(2)
    logf = open('/tmp/perps-radar-bot.log', 'ab')
    subprocess.Popen(
        ['python3', 'bot.py'],
        cwd=BOT_DIR, stdout=logf, stderr=subprocess.STDOUT,
        stdin=subprocess.DEVNULL, start_new_session=True,
        close_fds=True)
    logf.close()
    time.sleep(8)
    r = subprocess.run(['pgrep', '-f', 'python3 bot.py'],
                       capture_output=True, text=True)
    pids = [p.strip() for p in r.stdout.split() if p.strip()]
    if not pids:
        log('  bot did NOT come back up')
        return False
    # Confirm the fresh start in the log.
    try:
        tail = subprocess.run(['tail', '-5', '/tmp/perps-radar-bot.log'],
                              capture_output=True, text=True,
                              timeout=10).stdout
    except Exception:
        tail = ''
    if '[start] Pena bot starting' in tail or 'board:' in tail:
        log(f"  bot back up (PID {pids[0]}), board loaded")
        return True
    log(f'  bot PID {pids[0]} alive but start not confirmed in log')
    return bool(pids)


if __name__ == '__main__':
    raise SystemExit(main())
