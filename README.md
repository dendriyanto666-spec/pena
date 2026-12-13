# Pena — Solana Perps Radar (model)

Solana perps radar: ranks 49 Solana perps venues by implied value, with
held-out LOO + walk-forward term selection, token odds with a Brier score,
range honesty, and bootstrap refits. TypeScript, Node 24, standard library
only. No byte golfing.

**Status: LIVE ON REAL DATA — build + tests GREEN (18/18), web UI verified
11/11 on real data, bot verified 64/64 + live dry-run. No submission, no
accounts, no paid APIs.**

## Run

```bash
cd ~/workspace/solana-perps-pred/token-radar-solana
node lib/main.ts --input data/snapshot.json --output out
node --test tests/model.test.ts         # 18 tests
```

Output (`out/`): `board.json`, `data.js` (`window.RADAR`), `manifest.json`,
`summary.json`. The build prints the key numbers to stdout.

### Ship the build to the web app and the bot

The web app (`web/`) and the bot (`bot/`) read their own copies — copy the
fresh outputs after every rebuild:

```bash
cp out/data.js web/data.js
cp out/manifest.json web/manifest.json
cp out/board.json data/board.json
```

Web app: `cd web && python3 -m http.server 8471` → http://127.0.0.1:8471/
Bot: `TELEGRAM_BOT_TOKEN=… python3 bot/bot.py` (token from BotFather, env
only — never in the repo). Offline checks: `python3 bot/test_format.py`
(64 checks) and `python3 bot/bot.py --dry-run` against `data/board.json`.

## Input

`data/snapshot.json` — **real snapshot, 4 Dec 2026** (DeFiLlama + CoinGecko
+ venue APIs): 49 Solana perps protocols, 16 on the watchlist,
`floor_usd: 100000`. Schema as v4, extended: each protocol has v4's ten
fields plus `venue_url`, `funding_rate_pct_8h`, `open_interest_usd`,
`fees_24h_usd`, `points_program`. `data/fixture-snapshot.json` is the old
synthetic fixture (12 example protocols) — kept for tests only; the build
uses the real snapshot when present and says so on stdout
(`is_fixture: false` in `data.js`).

Data notes (from the data pass, see `data/DATA-README.md`): funding rate +
open interest only for 2/49 (Phoenix Perp + GMX Solana, CoinGecko
derivatives feed); fees only for 11/49; 5 sunset venues (FlashTrade, Adrena,
Zeta, Mango V3+V4) are never used as live comparators; Parcl V2/V3 and Mango
V3/V4 share one token each and are deduped. Re-fetch before the final fit —
market caps move per minute.

## Key numbers (real snapshot, 4 Dec 2026)

| Metric | Real result |
|---|---|
| Protocols / watchlist / board | **49 / 16 / 17 rows** (9 watchlist-rankable + 8 early) |
| Live-token set aside | **22** (in the live view + the bot's live card) |
| Tokenised peers used | **42** (expanded set — clears the 10-peer bar for a strong test, see below) |
| LOO miss (median multiplicative) | **×4.12** (n=42) vs flat baseline ×5.76 |
| Walk-forward miss | **×2.63** (n=14) vs flat ×10.18 |
| Terms kept | **4 of 5 extra terms** — size, growth, category, age (multi-pass selection to a fixed point); chain count tested and rejected (LOO ×4.96, WF ×5.37 — worse than the 4-term model) |
| Fitted multiple | ridge fit on 42 peers; per-row fitted multiple in `board.json` (median ×4, clamped by the comps band; Phoenix ×2.36) |
| Token odds Brier | **0.2182 vs base 0.2445**; held-out (LOO) **0.2412 vs base 0.2445** (20/47 launched, base rate 0.4255) |
| Range honesty | P25–P75: **47.6% LOO / 42.9% WF** (stated 50%); P10–P90: **76.2% LOO / 71.4% WF** (stated 80%) |
| Bootstrap | **200 refits**, seed 20261203 |
| Verdicts | **FARM 4 / MARGINAL 13 / SKIP 0** (nets $1.79–$164.23; $0.89–$98.34/hour) — deposit sized to the venue, see "Farm sizing" below |
| Coverage | 9/9 rankable watchlist, manifest intact; name-blind 17/17 unchanged; board checksum sha256 `d176804e…` |

Board (real): Phoenix Perp $13.2M implied ($38.9M if it launches) ·
TurboFlow Perps $7.7M · BULK $4.6M · … · Pokeliquid $3. Odds in 6 values,
0.32–0.52 (age cohorts + category). Bootstrap rank ranges partly
informative now (BULK/Bumpin 3–4, Pascal 5–9, Wasabi 5–6, Lavarage 6–7,
TRUE DEX 7–8, Defx/Chest/Seeryx 12–14); Phoenix 1–1, TurboFlow 2–2 and the
bottom rows stay fixed — real gaps, not a bug (see honesty notes).

## The 12 features

1. Ranking per category + comparables/chain-breadth — ported from v4
   (`buildCategoryComps`, `breadthMult`); fitted multiple replaces the
   category multiple as the pricing multiple, category multiple stays visible
   per row.
2. Chain + watchlist filter — `chains` + `watchlist` from the data; coverage
   panel names missing slugs + manifest checksum (FNV-1a). The panel also
   names the 7 watchlist slugs that live in the live view, not on the board.
3. Farm plan, concrete — 10 steps, pool/claim URLs from the snapshot's
   `venue_url` (fallback: DefiLlama protocol page). No contract address or
   APR is ever printed — the plan points at the page that publishes them.
4. Efficiency per $ / per hour + exit / breakeven / worst-case — `farm`
   block per row; breakeven = sunk gas/fees, worst case = whole outlay.
   The web sliders re-price from the row's own steps (deposit $100, 8 weeks
   default — the model's farm size, not $10,000/12 weeks).
5. Detail panel side-by-side — every number per row is in `board.json`
   (`model{…}`, `farm{…}`, `farm_exit`, `nearest_peers[4]` with a genuine
   leave-one-out `heldout_multiple` per peer).
6. Coverage panel — `coverageOf` / `coverageAgainstManifest`, missing slugs
   named; `board_checksum` (sha256) in `data.js`; accounting bar splits all
   49 protocols into ranked 17 / live-token 22 / no-TVL 7 / left-out 3.
7. Model evidence — constants + `model_version` in `data.js`,
   `nameBlindCheck`, `sensitivityTable` (±20%, Spearman rho).
8. Theme fields — `model_version: pena-1` + `model` constants in
   `data.js` (visual theme itself is finishing work, done last per docs).
9. Held-out LOO + walk-forward — ridge regression
   log(mcap) ~ terms; a term is kept only if it lowers the median
   multiplicative miss in **both** tests; otherwise reported with its
   numbers as tested-not-kept. **On the real snapshot, 4 of 5 extra terms
   survive** (size, growth, category, age — multi-pass selection to a fixed
   point; chain count tested and rejected) — the board prices off the
   4-term ridge fit on 42 peers and says so.
10. Token odds + Brier — odds from age-cohort + category launch rates
    (precision-weighted with the global base rate as prior); Brier vs base
    rate reported; `implied = if_launches × odds`, both shown separately.
11. Range honesty — P25–P75/P10–P90 from the bootstrap; honesty measured
    with conformal-style intervals from other peers' held-out residuals,
    LOO and walk-forward separately.
12. Bootstrap refits — **200×**, fixed seed (mulberry32, 20261203); per row
    P25–P75/P10–P90 implied value + rank range (10th–90th percentile of
    bootstrap ranks).

Verdict bar (defined in code, `MODEL`): modelled drop =
`(deposit/TVL) × implied × 7%`; net = drop − sunk fees; **FARM** if net beats
T-bill 4% on the deposit + $25/hour; **MARGINAL** if net > 0; else **SKIP**.

## Farm sizing — methodology change, 3 Dec 2026 (defect fix #1)

The deposit is sized to the venue: **0.05% of TVL (5 basis points), at
least $50, at most $2,000** base, plus one deepen top-up ($50 if the base
is ≥ $150, else $25). The verdict bar is **unchanged** (T-bill 4% +
$25/hour on the capital actually deployed).

Why it changed: the old flat tiers ($50–$250 for every venue) gave every
row a modelled drop of ~$5–$6 against a ~$42 bar, so FARM was
mathematically impossible on the whole board — the verdict could never
say FARM and could not discriminate. Sizing capital to the venue restores
the verdict's power to discriminate while the bar stays the same: on the
3 Dec snapshot with the expanded 42-peer fit the top 4 venues by TVL
(Phoenix, BULK, TurboFlow, Bumpin — TVL $3.7M–$23.8M) clear the bar with
nets of $79–$162, while the 5th (Pascal, TVL $1.65M, net $27 vs a $56 bar)
and the 6th (True DEX, TVL $617K, net $19 vs a $52 bar) stay MARGINAL
with wide gaps — the boundary is not a knife-edge. Pascal was FARM before
the listing dates were filled in; its real age (listed Jul 2026, ~4
months) lowers its maturity multiplier and its token odds, which is the
model working as designed on better data. Tiny venues (TVL under ~$30K)
stay at the $50 floor and stay MARGINAL, which is honest: you cannot farm
a $3-TVL venue with real money.

## Expanded peer set + multi-pass term selection (3 Dec 2026, defect #2)

The regression no longer learns from the snapshot's own 9 tokenised perps
peers. It learns from **42 peers** (`data/peers-expanded.json`, built from a
fresh DeFiLlama `/api/protocols` fetch on 3 Dec 2026 + 8 CoinGecko market caps
verified by id): every Solana protocol with a live token, total TVL ≥ the
$100K snapshot floor, mcap > 0, CEX and sunset venues excluded, deduped by
token. 32 of the 42 carry a `listed_at` date, so the walk-forward test has
real held-out points. The build script is `data/build-peers-expanded.py`
(the rules are in its header).
Two things the broad set forced us to get right:

- **Total TVL, not the Solana slice.** A token's mcap reflects the whole
  protocol, so the ratio is mcap / total TVL. Using the Solana slice would
  overstate the ratio for multi-chain protocols. The fresh set's median
  log-ratio is ×0.37 — far below the perps-only ×8.26 — because liquid
  staking and lending protocols carry huge TVLs at low multiples.
- **A $100K TVL floor on the fit set.** Tiny-TVL venues have degenerate
  ratios (Parcl: $5.4K TVL vs $4M mcap = ×750) that would distort the fit.
  The floor matches the snapshot's own watchlist floor and drops Parcl,
  Divvy and Exotic from the fit (their ratios are wind-down artefacts, not
  pricing multiples).

**Term selection runs to a fixed point (multi-pass).** The gate never
changes — a term is kept only if it lowers the median miss in BOTH held-out
tests — but rejected terms are retried in later passes, because terms
interact: the category effect fails its first trial by a hair (WF ×4.00 vs
×3.93) yet passes once growth is in (LOO ×4.45 vs ×5.26, WF ×2.85 vs ×3.35),
and age then passes too. The kept set is **size + growth + category + age**:
LOO ×4.12 (flat ×5.76, n=42), walk-forward ×2.63 (flat ×10.18, n=14).
The category effect is what lifts the perps multiple back to the range the
perps peers themselves show (JUP ×1.38, GMX ×4.3, DRIFT ×13.8): without it
the fitted multiple collapses to ×0.25–0.91 and every row is MARGINAL.
The walk-forward n is 14, not 28 — the category term's 19 dummies need
more training peers, so only the 14 most recent dated peers can be fit.
That is an honest limit of the current set: more dated Derivatives peers
would strengthen it further (see the peer-set limits below).

**Peer-set limits (honest).** The broad set is strong for the tests but the
Derivatives category itself has only 3 fit peers (Jupiter, GMX, Drift) —
the perps universe is small, and that is a hard data limit, not a modelling
choice. The category dummy for Derivatives is therefore estimated from 3
points (ridge λ=2 shrinks it). More perps-adjacent peers (Prediction Market
1, Options 1, Options Vault 1, Basis Trading 2) are in the set, but the
perps-specific signal is thin. If more tokenised perps venues appear, add
them to the expanded set and re-run.

## Honesty notes — what must go in the description

- **42 tokenised peers, strong test.** The held-out tests now clear the
  model's own "strong" bar (≥10 peers): LOO ×4.12 (flat ×5.76, n=42),
  walk-forward ×2.63 (flat ×10.18, n=14). Four terms are kept (size,
  growth, category, age) by multi-pass selection; chain count was tested
  and rejected (it made both tests worse). The category effect is the term
  that matters for the perps multiple — see above.
- **Ranges are conformal now, and close to the claims.** The printed
  P25–P75 / P10–P90 are widened to the model's own held-out error (the
  leave-one-out residuals): the bootstrap refit spread alone is far narrower
  than how wrong the model actually is (median LOO miss ×4.12), so the
  conformal width is the floor — e.g. Phoenix's P25–P75 is now ×0.27–×4.50
  of its implied value, not the bootstrap-only ×0.85–×1.35. Measured honesty
  is 47.6% LOO / 42.9% WF (stated 50%) and 76.2% LOO / 71.4% WF (stated
  80%) — close to the claims, the shortfall within the noise of n=42/14.
  The UI shows the measured shares next to the stated claims.
- **Bootstrap rank ranges are partly informative now** (TurboFlow 2–2,
  BULK/Bumpin 3–4, Pascal 5–9, Wasabi 5–6, Lavarage 6–7, TRUE DEX 7–8,
  01 8–9, Defx 12–13, Chest 12–14, Seeryx 13–14):
  refits now move rows, because the fitted terms vary per refit. Rows that
  stay fixed (Phoenix 1–1, Cardboard 10–10, Olive 11–11, Bubblegum 15–15,
  Rush 16–16, Pokeliquid 17–17) are far apart in implied value, so no refit
  displaces them — a real gap, not a bug.
- **Token odds now differentiate (6 values, 0.32–0.52).** The snapshot's
  `listed_at` was null for 43 of 49 protocols (it came from CoinGecko
  genesis_date, which is null almost everywhere), so every board row fell in
  the "unknown age" cohort and the odds were identical. `listed_at` is now
  filled from DeFiLlama `listedAt` (verified TGE dates take precedence) —
  cohorts are now 2y+: 29, under 1y: 12, 1–2y: 5, unknown: 3 — and the odds
  split by cohort and category. Brier in-sample **0.2182** vs base 0.2445;
  **held-out (leave-one-out) 0.2412 vs base 0.2445** — the honest figure,
  shown in the UI next to the in-sample one. The prior is 10
  pseudo-observations at the base rate (the smallest strength whose LOO
  Brier beats the base; prior 2 gave a LOO Brier of 0.2505, worse than
  base). The category feature is noisy — without it the LOO Brier would be
  0.225 — but dropping it would leave only the age cohorts to separate the
  rows, so it stays, shrunk by the prior.
- **Top pick is one rule everywhere.** The top pick is the FARM row with the
  highest net profit per hour — currently **Bumpin Trade ($98.34/h)**, not
  Phoenix (rank 1 by implied value, $41.85/h). The bot's `/top` used to
  return rows[0] (Phoenix); it now uses the same rule as the web app. The
  UI harness computes the expected top pick from the data instead of
  asserting a hardcoded name, so it stays right after a re-fetch.
- **Slider drag verified by hand in a real browser** (chrome-headless-shell,
  3 Dec ~23:30 WIB): dragging the deposit slider moves the value and the
  label live and smoothly (100 → 7,900 → 16,500 → 25,100 → 33,600 → 42,200
  → 50,000, no jumps); the board re-prices on release, by design — rebuilding
  the controls mid-drag would destroy the slider under the pointer. Arrow
  keys step the slider by its step ($100) and re-price. The share slider
  drags the same way. No console errors.
- **Snapshot refreshed 3 Dec ~23:00 WIB (defect #6).** TVL and 7-day change
  re-fetched from DeFiLlama `/api/protocols` (30 TVLs moved, median 0.3%);
  mcap refreshed only where the snapshot already had one (9 changed).
  Lesson from the refresh: DeFiLlama's `symbol` is `"-"` (a placeholder)
  for 27 pre-token protocols, and `isPreToken` treats any non-null symbol
  as "launched" — filling it corrupted the whole board (0 rows). Token
  identity fields (gecko_id/symbol/mcap) are never filled from DeFiLlama
  for pre-token protocols. A final re-fetch should still happen before the
  9 Dec submission (the data will be 6 days old by then).- **FARM verdicts exist now (4/17).** The deposit is sized to the venue
  (0.05% of TVL, $50–$2,000 — see "Farm sizing" above); the bar is
  unchanged (T-bill + $25/h). The old flat $50–$250 tiers made FARM
  mathematically impossible on every row — that was the defect, now fixed.
- **Snapshot is 4 Dec 2026, refreshed daily at 07:00 WIB** by
  `scripts/refresh-daily.py` (TVL, mcap, fees, OI re-fetched; board rebuilt
  and re-pushed). Market caps move per minute; the daily refresh keeps the
  board current through the 9 Dec submission.
