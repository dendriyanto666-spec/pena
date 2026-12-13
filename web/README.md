# Pena — Solana Perps Radar web app

Static web app (HTML + CSS + JS, no framework, no network) that reads
`data.js` and shows Pena, the Solana perps radar: pre-token perpetuals protocols
ranked by modelled implied value, with a farm verdict, a 10-step farm plan
and the evidence behind every number.

> Name: **Pena** (decided by the user 4 Dec 2026).

## Run it

```bash
cd web
python3 -m http.server 8471
```

Then open <http://127.0.0.1:8471/> in a browser.
No build step, no install, no network calls: every byte shown comes from
`data.js` beside the page.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Shell: loads `fonts.css`, `app.css`, `data.js`, `app.js` |
| `app.js` | All rendering + filters + scenario math + export |
| `app.css` | All styling. Every colour and font lives in `:root` variables |
| `fonts.css` | `@font-face` for Variels (display font) — see finishing section |
| `fonts/` | Empty for now — downloaded font files go here (local only, no CDN) |
| `data.js` | **FIXTURE** — small stand-in data, see below |

## Two modes

- **Simple (default).** For beginners: one big top-pick card (name, verdict
  FARM / MARGINAL / SKIP, net per hour, plain words — no jargon), then one
  card per protocol with a one-line plain reason. Tap any card for detail.
- **Mode Pro** (button, top right). The dense board: KPI strip (6 cards),
  protocol accounting bar, full table (rank, bootstrap rank range, protocol,
  TVL, 7D, no-token age, token odds, if-it-launches, implied value, P25–P75,
  verdict + net of fees, net/hour), plus evidence tables below the board.

Both modes share the sticky detail panel (click a row — it stays beside the
board, it is not a modal): **How the figure is made** (TVL → base multiple →
size curve + category effect → value if it launches → token odds → implied
value, with P25–P75 / P10–P90 and the bootstrap rank range), **Farm verdict**
(money at risk, fees, modelled drop, net, net/hour, T-bill + $25/hour
benchmarks, breakeven / worst case / exit rules), **Farm plan — 10 steps**
(each step: cost + time + totals), **Nearest priced peers** (live-token
protocols with cap/TVL and held-out model multiple).

## Filters & scenario

- Verdict tabs: All / Farm / Marginal / Skip (live counts)
- Tier: All tiers / Watchlist / Early (below the floor)
- Chain, category, search by name/chain/category
- Token status: Pre-token / Live token
- Sliders: **Deposit** ($100–$50,000), **Drop share** (1–20%),
  **Horizon** (4–26 weeks). Moving a slider re-prices every farm live:
  drop = implied value × drop share × (deposit / TVL); fees = weekly fee ×
  weeks; net = drop − fees; net/hour = net / hands-on hours. The verdict
  follows: FARM when net > 0 and net/hour ≥ $25, MARGINAL when net > 0,
  SKIP when fees eat the drop.
- **CSV / JSON export** of the filtered board (current scenario included).
- State (mode, filters, sliders, selected row) lives in the URL hash, so a
  filtered view can be shared by link.

## The 12 features — where each one shows

| # | Feature | Where |
| --- | --- | --- |
| 1 | Ranking per category + comparables | Pro table (sortable) + nearest priced peers in every detail panel |
| 2 | Chain + watchlist filter | Controls: chain select, tier select, watchlist coverage |
| 3 | Concrete farm plan | Detail panel: 10 steps, each with cost + time + totals |
| 4 | Efficiency per $/hour + exit / breakeven / worst case | Detail panel: farm verdict grid + benchmarks + exit list |
| 5 | Detail panel side-by-side, sticky | Detail panel stays beside the board while it scrolls |
| 6 | Coverage names the missing slugs | Coverage panel (both modes): names `marginfi` in the fixture |
| 7 | Model proof (constants + permutation + sensitivity ±20%) | Pro: provenance panel (constants + derivation) + robustness panel |
| 8 | Theme | Dark functional theme; all colours/fonts in `:root` in `app.css` (finishing later) |
| 9 | LOO + walk-forward | Pro: out-of-sample evidence tables |
| 10 | Token odds + Brier | Pro: KPI strip + odds table; detail panel shows per-row odds |
| 11 | Range honesty P25–P75 / P10–P90 | Pro: KPI strip + honesty table; detail panel shows both ranges per row |
| 12 | Bootstrap refits + rank range | Detail header + table Range column (`#lo–hi` across 200 refits) |

## Data — fixture now, real data later

`data.js` is **real model output** (snapshot 3 Dec 2026): 17 pre-token rows
(Phoenix Perp top by implied value, $13.4M implied; top pick Bumpin Trade,
$97.15/h) + 22 live-token peers, `is_fixture: false`. The shape contract is
documented in the header comment of `data.js`. The coverage panel names the 7 watchlist slugs that live in the
live view, not on the board (adrena-protocol, drift-trade, flashtrade,
gmx-solana, jupiter-perpetual-exchange, prdt, zeta).

## Theme / font finishing (last step)

- Do not touch until all 12 features run on real data.
- Theme direction: dark + elegant, one calm accent, generous spacing, thin
  borders, no neon/rainbow. All colours and fonts are CSS variables in
  `app.css` `:root`, so finishing changes one block.
- Font: download from dafont.com into `web/fonts/`, declare `@font-face` in
  `fonts.css`, point `--font-display` at it. Candidates (not final):
  "Perfect Romantic", "Adjust Smile", "Variels" for display;
  "Elegant" / "Elegante" as script accent for the wordmark only.
  Check the licence first and record it in `fonts.css`.
  See `../docs/design-finishing.md`.

## Verification (3 Dec 2026, real data)

- `node --check` on `data.js` and `app.js`: pass.
- Served with `python3 -m http.server`, all files return HTTP 200.
- Headless DOM harness (`/tmp/radar-dom-test-real.js`, Node `vm` + minimal
  DOM shim — no browser was available in this environment): 11/11 checks
  pass — simple mode top pick (computed from the data) + 16 cards + coverage naming
  adrena-protocol, detail panel with 10 steps + peers (with held-out
  multiples) + ranges + bootstrap, Pro mode 6 KPIs + accounting (17+22+7+3
  = 49) + 17-row table + evidence/robustness/model/provenance, Farm filter
  → 4 FARM rows, search "phoenix" → 1 row,
  Early tier → 8 rows, deposit slider re-prices, CSV + JSON export (17
  rows), live-token tab (n/a for zero-TVL Cap/TVL), mode toggle back to
  simple. No console errors in any driven path; no Infinity/NaN anywhere.
- Real-data internal consistency checked: for every row, stored
  drop/net/net-per-hour match the row's own farm steps, and
  `if-launches × token odds = implied` (within rounding).
- **Not verified in a real browser** (no Chromium in this environment):
  visual layout, slider dragging feel, and the sticky panel on a narrow
  screen still need one real-browser look before submit.

## Finishing verification (3 Des 2026, ~21:40 WIB — after theme + font)
- Display font **Variels** (dafont, free for personal use — see
  `fonts.css` + `fonts/VARIELS-LICENSE.txt`): headings + top-pick/detail
  protocol names only; body/numbers unchanged. Glyph coverage checked
  against every heading character in the data (no missing glyphs).
- Theme: palette unchanged (near-black + one calm accent per verdict);
  display headings now weight 400 (Variels ships Regular only).
- UI harness re-run after the changes: **11/11 pass** (`ALL CHECKS PASSED`).
- Real-browser check (chrome-headless-shell from the Playwright cache —
  no system Chromium): all files HTTP 200, **zero console errors** on
  desktop simple, desktop Pro + detail, and narrow 390px + detail.
- Narrow-screen overflow bug found + fixed (was pre-existing, not from
  the font — reproduced at scrollWidth 469 with the original system-ui
  CSS): `minmax(0, 1fr)` on `.board-layout` / `.top-pick` (≤1100px),
  `min-width: 0` on `.board-layout` children, `.tag` wraps (≤900px).
  After the fix: scrollWidth 375 = layout width at 390px viewport
  (390 − 15px scrollbar), simple + Pro + detail open. Desktop 1440
  unaffected (1425 = 1440 − scrollbar).
- Not checked hands-on: slider dragging feel (harness covers re-pricing
  logic; the drag feel still wants one human pass). Top pick live is
  Bumpin Trade ($97.15/h — FARM row with the highest net/hour); the
  harness now computes the expected top pick from the data.
  See `docs/design-finishing.md`.
