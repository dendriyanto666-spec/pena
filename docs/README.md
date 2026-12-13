# Pena - Solana Perps Radar

**The last word on Solana perps. Find the farm, skip the noise.**

Pena ranks every perpetuals venue on Solana that has no token yet, prices what a token would be worth if one launches, and tells you in plain words whether farming it is worth your time and money. It runs as a [web app](https://pena-beta.vercel.app/) and a [Telegram bot](https://t.me/penasol_bot).

- **Web app:** https://pena-beta.vercel.app/
- **Telegram bot:** [@penasol_bot](https://t.me/penasol_bot)
- **Source code:** https://github.com/SlametKoplingg/pena
- **Snapshot:** 4 December 2026, refreshed daily at 07:00 WIB
- **Board today:** 17 pre-token venues ranked, **4 FARM / 13 MARGINAL / 0 SKIP**
- **Top pick today:** Bumpin Trade, **$98.34 per hour** (net $164.23)
- **Model version:** pena-1

---

## Contents

1. [What is Pena](#1-what-is-pena)
2. [Who it is for](#2-who-it-is-for)
3. [The 12 features](#3-the-12-features)
4. [How it works](#4-how-it-works)
5. [How to use it](#5-how-to-use-it)
6. [Advantages](#6-advantages)
7. [Weaknesses and how they are handled](#7-weaknesses-and-how-they-are-handled)
8. [FAQ](#8-faq)
9. [Appendix: the full board, 4 December 2026](#appendix-the-full-board-4-december-2026)

---

## 1. What is Pena

Solana has the busiest perpetuals scene in crypto, but it is scattered. Dozens of perps venues run on Solana, some with a token already, some without. The ones without a token are the interesting ones for a farmer: if they ever launch a token, early users are often the ones who get rewarded. The problem is knowing which ones are worth the effort.

Checking this by hand means opening forty-nine protocol pages, comparing TVL numbers that are measured differently, guessing what a token would be worth, and then doing the arithmetic on deposit size, fees, and time. Nobody does that properly, so most people farm by rumour: whatever is loud on social media, whatever a friend mentioned, whatever paid for attention.

Pena does the boring work instead. It takes a snapshot of 49 Solana perps protocols, fits a pricing model on the 42 tokenised peers that already have a market cap, and turns each pre-token venue into one number: its **implied value**, the market cap its token would plausibly have if it launched. Then it runs a farm test on that number. A venue is **FARM** only when the modelled reward clears a real bar: the risk-free return on the same money plus $25 for every hour of your time. If the reward is positive but does not clear the bar, it is **MARGINAL**. If it does not even cover its fees, it is **SKIP**.

The answer is always shown with its workings. Every row carries its TVL, its fitted multiple, its token odds, its likely value range, its rank range across 200 bootstrap refits, and a 10-step farm plan with a dollar cost and a time cost per step. Nothing is hidden behind a score. If the model is wrong, you can see exactly where it is wrong.

Pena was built for the **Solana Perps and Prediction Markets Hackathon** (deadline 9 December 2026, 04:00 WIB; $51,000 prize pool; judges World, Phoenix, Solflare) in the **Perps** vertical, category **Trading: bots and agents**. The hackathon asks for a real product people want to use, a working end-to-end demo, a reason it belongs on Solana, and quality of execution. Pena answers each of those in order: the product is a decision tool for the busiest perps chain, the demo runs on the web and in Telegram today, and the whole point is Solana's perps scene.

### The problem, in one paragraph

Perps on Solana are fragmented across 49 protocols with different sizes, ages, categories, and chains. A farmer's real question is not "which venue is biggest" but "which venue pays me enough for my time and capital if a token launches". That question needs a price for something that does not exist yet, a probability that it ever exists, and a cost model for the farming itself. Pena answers all three from the same data, in one place, refreshed every day.

---

## 2. Who it is for

**Perps traders who farm airdrops.** You already trade perps on Solana and you want to know where your capital and your hours earn the most if a token launches. Pena ranks the venues, sizes the deposit, and hands you a 10-step plan with an exit rule. Example: on the 4 December board, Bumpin Trade pays $98.34 an hour on a $1,933 deposit, while Phoenix, the biggest venue by implied value, pays $41.85 an hour. Size and pay are not the same thing, and Pena shows you both.

**Beginners who have never farmed.** The default view is simple on purpose: a top pick, a verdict, a profit per hour, and plain language. No jargon, no unexplained numbers. A beginner can open the web app, read "Bumpin Trade, FARM, $98 an hour", tap the row, and follow ten steps. The detail panel explains every figure in sentences, not formulas.

**Experienced farmers and analysts.** Pro mode opens the full table: TVL, 7-day change, no-token age, token odds, if-it-launches value, implied value, and the model evidence strip (walk-forward miss, range honesty, Brier score, terms kept, bootstrap refits). Filters, sliders, CSV/JSON export, and shareable URLs let you test your own scenario: a different deposit, a different drop share, a different horizon.

**Telegram users.** Everything the web app does is also in [@penasol_bot](https://t.me/penasol_bot): `/top` for today's pick, `/check <name>` for one venue, `/farm <name>` for the full 10-step plan, `/board` for the ranking. The bot is for people who live in Telegram and want an answer without opening a browser.

**What Pena is not.** It is not a trading signal, not financial advice, and not a promise that any token will launch. It never says a token *will* launch. It says: *if* one launches, here is the plausible value, here is the chance, and here is whether the farm pays. The page never says a token will launch.

---

## 3. The 12 features

Every feature below is live in the product today. Each one is explained with a concrete example from the real 4 December 2026 board.

### 3.1 Ranking by category, with comparables and chain breadth

The board is not one flat list. Each venue is priced against its own category peers, and the detail panel shows the four nearest priced peers with their genuine held-out multiples, so you can see whether a venue is cheap or expensive relative to things like it.

Example: Bumpin Trade is a Derivatives venue on Solana. Its fitted multiple is built from the 42 tokenised peers, adjusted by the kept terms (size curve, category effect, 7-day growth, age). Its category multiple, the median market-cap-to-TVL ratio of live-token Derivatives peers, is shown separately in the detail panel, so the category effect is visible rather than buried inside one number.

### 3.2 Chain and watchlist filter, with a coverage panel that names what is missing

The board covers a watchlist of 16 protocols. The coverage panel says exactly which ones are ranked and which ones are not, and the manifest carries a checksum (SHA-256) of the board so a stale or tampered copy is detectable. The panel also names the 7 watchlist slugs that already have a token and therefore live in the live-token view, not on the board.

Example: on 4 December the coverage panel reads "Watchlist covered 9 / 9, pre-token rows scored 17, worth farming 4 of 17, live-token protocols set aside 22". The protocol accounting bar splits all 49 snapshot protocols into four groups: 17 ranked pre-token, 22 token trades (priced comparators), 7 with no TVL recorded, 3 left out by the house rules. Nothing is silently dropped.

### 3.3 A farm plan that is concrete, not generic

Every FARM and MARGINAL row carries a 10-step plan with a dollar cost and a time cost per step, a pool link and a claim link taken from the venue's own official page, and an exit rule. No contract address and no APR is ever printed, because both go stale and both are how people get phished.

Example: `/farm bumpin-trade` costs $1,934.35 and takes about 1 hour 40 minutes: set up a fresh wallet ($0, 5 min), verify Bumpin Trade from its official page (https://www.bumpin.trade/), fund the wallet with USDC, read the risk first, deposit $1,883 of USDC as margin, deepen once with $50 more, touch the position once a week, watch the exit rule, keep a farm log, and claim only from the link the protocol itself publishes. The exit rule is explicit: leave if TVL falls below $2M, if withdrawals pause, or if a week's funding cost jumps past $10.

### 3.4 Efficiency per dollar and per hour, plus exit, breakeven, and worst case

Each row shows net profit, net per hour, and the farm block breaks the verdict into its parts: at-risk capital, fees, modelled drop, net, hands-on time, and net per hour. The breakeven is the sunk gas and fees; the worst case is the whole outlay. The web sliders re-price the plan from the row's own steps, so changing the deposit or the drop share changes the verdict live.

Example: Bumpin Trade's farm block reads "FARM: $1,933 for 4.3 weeks buys modelled drop $166 for $1 fees and 1.7h work, net $164, $98/h, vs $6 from same money in a 4% T-bill". Pascal's reads the same shape with smaller numbers: deposit $878, net $27.60, $13.80/h, against a bar of $55.77, so it is MARGINAL. The comparison is always against the same money sitting in a T-bill, not against zero.

### 3.5 A detail panel beside the board

Clicking any row opens a detail panel next to the board with every number for that venue in one place: how the figure is made (TVL, base multiple, size curve, category effect, value if the token launches, token odds, implied value, likely range, wide range, rank across bootstrap refits), the venue's live data (funding, open interest, fees, with "not reported" stated plainly where the feed has none), the farm verdict, and the 10-step plan.

Example: Bumpin Trade's detail panel shows TVL $3.8M, value if the token launches $12.4M, token odds x0.37, implied $4.6M, likely range P25-P75 $1.3M-$20.7M, wide range P10-P90 $346K-$80.7M, and rank 3-4 across 200 bootstrap refits.

### 3.6 A coverage panel that accounts for all 49 protocols

The accounting bar and the coverage panel together account for every protocol in the snapshot. 17 are ranked, 22 already have a token and serve as priced comparators, 7 recorded no TVL, and 3 were left out by the house rules (the five sunset venues FlashTrade, Adrena, Zeta, Mango V3 and Mango V4 are never used as live comparators). The board checksum is printed in the data file so any copy can be checked.

Example: the 4 December accounting bar reads "Ranked - pre-token 17, Token trades - priced comp 22, No TVL recorded 7, Left out by the house rules 3", which sums to 49.

### 3.7 Model evidence on the page, not in a footnote

The web app prints its own evidence: the model version (pena-1), the held-out test results, the range-honesty numbers, the Brier score, the terms kept, the bootstrap refit count and seed, a sensitivity table (what happens to the ranking when one weight moves 20%, measured by Spearman rank correlation and top-10 stability), and a name-blind check (re-running the model with venue names hidden; on 4 December all 17 values were unchanged, which means the ranking does not depend on names).

Example: the evidence strip in pro mode shows walk-forward miss x2.63 (flat x10.18), range honesty 43% - 71% (walk-forward, stated 50% - 80%), Brier 0.218, terms kept 5 of 6, worth farming 4 of 17, watchlist ranked 9 / 9.

### 3.8 Theme fields: the model version travels with the data

The data file carries `model_version: "pena-1"` and all model constants alongside the board, so the web app, the bot, and anyone reading the data all agree on which model produced which numbers. A future model version will be a new version string, not a silent change.

### 3.9 Held-out tests: leave-one-out and walk-forward

The fitted multiple is not judged on the data it was fitted on. Two held-out tests run on the 42 tokenised peers: leave-one-out (fit on 41, predict the 42nd, repeat for all 42) and walk-forward (fit on the earlier listings, predict the later 14). A term is kept only if it lowers the median multiplicative miss in **both** tests. Four of the five extra terms survive: size curve, 7-day TVL growth, category effect, and age. Chain count was tested and rejected: it made leave-one-out worse (x4.95) and walk-forward much worse (x5.36).

Example: the full model misses by x4.12 leave-one-out and x2.63 walk-forward, against x5.76 and x10.18 for the flat median with no terms. The model is wrong by a factor of two to four on a typical venue, and it says so on the page.

### 3.10 Token odds, with a Brier score against the base rate

Token odds are not a guess. They come from the peers' record: of 47 peers, 20 launched a token, a base rate of 42.55%. The odds for a venue are its age cohort's launch rate blended with its category's launch rate, precision-weighted with the global base rate as a prior. The result is six odds values from 0.32 to 0.52. The Brier score (0.218 in-sample, 0.241 held out) beats the base-rate score of 0.245, so the odds carry a little signal, not much.

Example: Wasabi Perps and Lavarage both carry 48% odds, the highest on the board, because their age cohort and category launch more often. Phoenix carries 34% despite being the largest venue, because its cohort launches less often. Implied value is the if-it-launches value times the odds, and both numbers are shown: Phoenix would be worth $38.87M if it launches, $13.17M after odds.

### 3.11 Range honesty, measured, not assumed

The printed ranges (P25-P75 and P10-P90) come from 200 bootstrap refits, but bootstrap spread alone is far narrower than how wrong the model actually is, so the ranges are widened to the model's own held-out error (the leave-one-out residuals). Then the honesty of those ranges is measured: what share of later-listed caps actually fell inside them. Leave-one-out, 47.6% fell inside P25-P75 (stated 50%) and 76.2% inside P10-P90 (stated 80%). Walk-forward, 42.9% and 71.4%. The ranges are slightly too narrow, and the page prints the miss rather than hiding it.

### 3.12 Bootstrap refits: 200 of them, seeded

The whole model is refitted 200 times on resampled peers with a fixed seed (20261203), so the result is reproducible. Each row gets a rank range from those refits: the 10th to 90th percentile of its bootstrap ranks. That is why the board shows ranges like "Bumpin 3-4" and "Pascal 5-9" instead of a single rank. A venue whose rank range is wide is a venue the model is unsure about, and the board says so.

Example: Phoenix is rank 1-1, the only venue the model is sure about at the top. Pascal is 5-9, five places of uncertainty. Pokeliquid is 17-17, sure at the bottom.

---

## 4. How it works

![How Pena turns raw data into a verdict](images/flowchart.svg)

### Step 1. Collect the data

Two public feeds, refreshed every day:

- **DeFiLlama** (`/api/protocols`): TVL, 7-day TVL change, 24h fees, and the date each protocol was first listed. TVL here is the protocol's **total** TVL across all chains, as DeFiLlama reports it, not Solana-only TVL. That is a deliberate choice, documented as a limitation in section 7.
- **CoinGecko** (free API, no key): market caps for the live-token protocols, used to verify token IDs and to price the peers; and the derivatives feed for open interest and funding rates, where venues report them.

The result is a snapshot of **49 Solana perps protocols** dated 4 December 2026. Sixteen of them are on the watchlist (at least $100K of TVL and no token on record). Twenty-two already have a token. Seven recorded no TVL. Three were left out by the house rules.

### Step 2. Fit the pricing model on the peers that already have a token

The 42 tokenised peers are the training set. For each peer, Pena knows its TVL and its market cap, so it knows the market-cap-to-TVL multiple the market actually paid. The model is a ridge regression on log market cap, with terms for size (log TVL), 7-day TVL growth, category, and age (years listed). Each candidate term is tested in both held-out tests (section 3.9) and kept only if it helps in both. The flat median multiple across the 42 peers is the starting point; the kept terms adjust it per venue.

The fitted multiple is the model's answer to "what multiple would the market pay for a venue like this one". The median multiple is around x4, clamped by the comparables band.

### Step 3. Price the token odds

Separately, Pena asks how likely a venue is to launch a token at all. The peers' record says 20 of 47 launched, a 42.55% base rate. A venue's odds come from its age cohort's launch rate and its category's launch rate, blended with the base rate as a prior. The six odds values on the board run from 0.32 to 0.52.

### Step 4. Compute the implied value

For each pre-token venue:

```
if it launches  = TVL x fitted multiple
implied value   = if it launches x token odds
```

Both numbers are shown. Phoenix, the largest venue, would be worth $38.87M if it launches and $13.17M after its 34% odds. Bumpin Trade would be worth $12.4M if it launches and $4.61M after its 37% odds. The board is ordered by implied value, strongest first, and the rank range from the 200 bootstrap refits is shown beside each rank.

### Step 5. Run the farm test

Implied value alone does not make a farm. Pena sizes a deposit for each venue, **0.05% of its TVL, between $50 and $2,000**, plus one deepen top-up ($50 if the base deposit is $150 or more, otherwise $25). Then:

```
modelled drop = (deposit / TVL) x implied value x 7%
net           = modelled drop - gas and fees
bar           = T-bill return on the deposit (4% x hold days / 365)
              + $25 x total hours of work
```

The verdict follows from net against the bar:

- **FARM** when net beats the bar. The farm pays more than the same money in a T-bill and more than $25 an hour for your time.
- **MARGINAL** when net is positive but does not clear the bar. The farm makes money, just not enough to be worth it at this size.
- **SKIP** when net is zero or negative. The modelled drop does not even cover the fees.

![The verdict bar: net profit decides](images/verdict-scale.svg)

Two worked examples from the real board:

**Bumpin Trade, FARM.** Deposit $1,933, hold 30 days. T-bill return $6.36, time cost $41.75 (1.7 hours at $25), so the bar is $48.11. Modelled drop $165.58, fees $1.35, net $164.23, which is $98.34 an hour. Net clears the bar by more than three times, so it is FARM, and because it has the highest net per hour of the four FARM rows, it is the top pick.

**Pascal, MARGINAL.** Deposit $878, hold 60 days. T-bill return $5.77, time cost $50.00 (2 hours), so the bar is $55.77. Modelled drop $29.15, fees $1.55, net $27.60, which is $13.80 an hour. Net is positive, so it is not SKIP, but it is about half the bar, so it is MARGINAL.

The top pick rule is one rule everywhere, web and bot: the FARM row with the highest net per hour. That is Bumpin Trade on 4 December, not Phoenix, even though Phoenix is rank 1 by implied value. Biggest and best-paying are different questions, and Pena answers the second one.

### Step 6. Publish to the web app and the bot

The model output becomes three files: `board.json` (the 17 rows with all model and farm numbers), `data.js` (the same data for the web app, plus the model constants and evidence), and `manifest.json` (snapshot date, source, and the board checksum). The web app reads `data.js`; the Telegram bot reads `board.json`. Both show the same numbers, because they read the same build.

### Step 7. Refresh every day

A daily refresh runs at **07:00 WIB**. It re-fetches TVL, 7-day change, market caps, fees, and open interest from DeFiLlama and CoinGecko, updates only the moving fields in the snapshot, and rebuilds the board. Verified metadata, listing dates, token status, venue URLs, is never overwritten by the refresh. If a feed fails, the old number is kept and the refresh is retried; a number is never invented. The first refresh on 4 December changed 102 fields across 41 venues; the verdict counts stayed 4 FARM / 13 MARGINAL / 0 SKIP, the top pick stayed Bumpin Trade ($97.15 to $98.34 an hour), and the only rank change was Bumpin and BULK swapping places 3 and 4.

The peer fit set (the 42 peers from 3 December) is not re-fitted daily. Only the venue data moves. A full peer re-fit is separate work, because it needs judgement about which peers still belong in the set.

---

## 5. How to use it

### 5.1 The web app

Open https://pena-beta.vercel.app/. No account, no wallet connection, nothing to install.

![The Pena web board in simple mode, 4 December 2026](images/web-board.png)

**Simple mode (the default).** The page opens with one question, "Which Solana perps are worth farming?", the top pick (Bumpin Trade, $98 an hour), the verdict counts (4 FARM / 13 MARGINAL / 0 SKIP), and the 17 rows in rank order. Below the board are three sliders: deposit, drop share (default 7.0%), and horizon (default 8 weeks). Moving a slider re-prices every row live, because the verdict is computed from the row's own numbers, not from a fixed table.

**Click a row.** The detail panel opens beside the board with the full workings for that venue: how the figure is made, the venue's live data, the farm verdict with its cost breakdown, and the 10-step plan. The panel also shows the nearest priced peers, so you can check the model's homework.

**Pro mode.** The toggle at the top right switches to a dense table (TVL, 7-day change, no-token age, token odds, if-it-launches value, implied value) and the evidence strip: walk-forward miss, range honesty, Brier score, terms kept, verdict counts, and watchlist coverage. Pro mode also shows the protocol accounting bar and the sensitivity table.

**Filters and export.** Search by name, chain, or category; filter by category, chain, tier, verdict, and token status (pre-token or live-token). The live-token tab shows the 22 protocols that already have a token, with their market caps. Export the current view as CSV or JSON. Every view has a shareable URL: `#p=bumpin-trade` opens a venue's detail, `#mode=pro` opens pro mode.

### 5.2 The Telegram bot

Open [@penasol_bot](https://t.me/penasol_bot) and send `/start`. The bot answers from the same daily board as the web app. It does not fetch live internet data; it reads the local board file, which is rebuilt every morning at 07:00 WIB.

**Commands:**

| Command | What it does |
|---|---|
| `/start` | Greeting plus the button menu |
| `/top` | Today's top pick with verdict and profit per hour |
| `/check <name>` | Verdict card for one venue, e.g. `/check drift` |
| `/farm <name>` | Full 10-step farm plan, e.g. `/farm bumpin-trade` |
| `/help` | The command list and what the verdicts mean |
| `/board` | The full 17-row ranking |

`/top` today answers:

> Top pick today: Bumpin Trade
> Verdict: ✅ FARM
> Profit: $98.34 per hour ($164.23 total)
>
> Bumpin Trade holds $3.7661M of TVL with no token yet. The model gives it 37% token odds and an implied value of $4.60867M if a token launches.
>
> See the full plan: /farm bumpin-trade

**Buttons.** The `/start` menu has five rows: Top Pick; Check and Farm Plan (which open a two-column venue picker with all 17 venues); Board and Help; Web (opens https://pena-beta.vercel.app/ in the browser) and Docs (opens this documentation); Refresh (reloads the board). Tapping a button edits the same message instead of sending a new one; the back arrow returns to the main menu. In the picker, ✅ means FARM and ⚠️ means MARGINAL or SKIP.

![The bot's start menu with its five rows of buttons](images/bot-menu.png)

**`/check` answers with a verdict card.** Implied value, token odds, likely range, net and net per hour, TVL, a one-paragraph explanation, a plan in short (set up, trade, close out), the plan cost and time, and the venue link.

![A /check verdict card for Bumpin Trade](images/bot-check.png)

**`/farm` answers with the full 10-step plan.** Each step has its own dollar cost and time cost, then the totals: total cost $1,934.35, total time about 1 hour 40 minutes, expected net $164.23 ($98.34 per hour).

![A /farm plan for Bumpin Trade, all ten steps](images/bot-farm.png)

*Note on the bot screenshots: these three images are mockups in Telegram's dark style, built from the bot's real reply text, copied verbatim from the bot's own formatter. They are not captures of a live Telegram client, because a live client cannot be screenshotted from this workspace. The text, the button labels, and the layout match the live bot exactly.*

**Limits.** Each chat can send one `/check` or `/farm` per minute and at most 50 a day. `/start`, `/help`, and `/top` are never limited, and a refused request costs no quota. The bot only covers perps venues: meme coins cannot be searched, and SOL itself is Solana's native token, not a venue, so `/check sol` says so in plain words. Commands need the `/` in front; a message without it is not a command.

---

## 6. Advantages

**Against checking by hand.** Forty-nine protocols, three feeds, one model, one verdict. A manual check takes hours and still ends in a guess about what a token would be worth. Pena does the same work in seconds and shows every step.

**Against a single score.** Most tools hand you a number and ask you to trust it. Pena hands you the number, the range, the rank range, the peers it was priced against, and the test results that say how wrong the model usually is. You can disagree with it precisely, instead of vaguely.

**Against farming by rumour.** The verdict bar is a real opportunity cost: the same money in a T-bill plus $25 an hour for your time. A venue has to beat that, not just look popular. On 4 December, 13 of 17 venues are MARGINAL: they make money on paper, but not enough to be worth the hours. That is the answer most farming guides never give.

**Against a black-box model.** The model is fitted on named peers with named terms, tested held-out in two ways, and re-run 200 times with a fixed seed. The evidence is on the page, including the parts that look bad (the range honesty is below its stated coverage; the token odds barely beat the base rate). A model that reports its own misses is more useful than one that hides them.

**Against a web-only tool.** The same board lives in Telegram, where many Solana users already are. A farmer can check a venue from a chat without opening a browser, and the bot's answers are short enough to read on a phone.

**Free and private.** No account, no wallet connection, no tracking. The web app and the bot are free to use. Pena never asks for a seed phrase, never asks to connect a wallet, and never moves money.

---

## 7. Weaknesses and how they are handled

Pena is a model, not a promise. This section lists what is weak about it, honestly, and what is done about each weakness.

**The model is wrong by a factor of two to four on a typical venue.** Leave-one-out miss x4.12, walk-forward miss x2.63. That is the honest error of pricing a token that does not exist yet from 42 peers. Mitigation: the printed ranges are widened to the held-out error, not just the bootstrap spread; each row shows a rank range across 200 refits; and the verdict bar demands a large margin (T-bill plus $25 an hour), so a venue has to be clearly profitable, not marginally profitable, to earn FARM.

**The printed ranges are slightly too narrow.** 47.6% of later-listed caps fell inside the P25-P75 range (stated 50%) and 76.2% inside P10-P90 (stated 80%) on leave-one-out; walk-forward is 42.9% and 71.4%. Mitigation: the miss is printed on the page next to the stated coverage, so nobody mistakes the range for a guarantee.

**Drift's TVL is doubtful.** DeFiLlama reports Drift at $540K, which is far below its real scale; the adapter probably counts a subset of its contracts. Mitigation: the number is shown as reported and flagged in the documentation, and Drift already has a token, so it sits in the live-token view and never enters the board or the peer fit as a pre-token row. The same caution applies to any venue whose TVL looks wrong against its reputation; the snapshot is only as good as its feeds.

**Funding and open interest exist for only 2 of 49 venues.** Only Phoenix and GMX Solana report them through the CoinGecko derivatives feed. Mitigation: funding and open interest are not model drivers, so their absence does not change any verdict. Where the feed has nothing, the detail panel says "not reported" and explains why, instead of showing a zero.

**The derivatives fit has only 3 peers.** Only Jupiter, GMX, and Drift have enough derivatives data to fit on, which is a hard data limit. Mitigation: the derivatives angle is disclosed as a limit and is not used to price anything. The model prices from TVL, growth, category, and age, where the peer set is 42.

**TVL is total protocol TVL, not Solana-only.** DeFiLlama reports a protocol's TVL across all chains. A venue that is big on another chain looks bigger than its Solana presence. Mitigation: the choice is documented here and in the data notes. The category effect partly absorbs it, and the board is about Solana perps venues, so a venue with a large off-Solana footprint should be read with that in mind.

**The peer set is historical and not re-fitted daily.** The 42 peers were fitted on 3 December and are not re-fitted by the daily refresh; only the venue data moves. Mitigation: the daily refresh is deliberately limited to moving fields, and a full peer re-fit is separate judged work, because deciding which peers still belong in the set needs a human decision, not an automatic one.

**Token odds are coarse and barely beat the base rate.** Six odds values from 0.32 to 0.52, Brier 0.2412 held out against 0.2445 for the base rate. The odds carry a little signal, not much. Mitigation: the Brier score is printed beside the odds, and the implied value is always shown next to the if-it-launches value, so a reader can see how much of the number is odds and how much is size.

**Funding rates cannot be refreshed.** CoinGecko's derivatives feed no longer returns the tickers the refresh used to compute a median funding rate, so funding keeps its old values and is never faked. Mitigation: the limitation is recorded in the refresh report, and funding is not a model input.

**A token may never launch, and farming carries its own risks.** The model prices a hypothetical. A venue can stay tokenless forever, a contract can be exploited, and a claim link can be a phishing copy. Mitigation: the page never says a token will launch; the farm plan verifies the venue from its official page, uses a fresh wallet, never signs an approval from a DM link, and carries an explicit exit rule (TVL below half, withdrawals paused, funding cost jumping).

**The smallest venues are fragile.** The bottom of the board has venues with $3 to $1,104 of TVL. Their modelled numbers are a few dollars and depend on tiny inputs. Mitigation: they are all MARGINAL with nets of $1.79 to $5.26, which the board itself shows is not worth anyone's time. Their presence is honest accounting, not a recommendation.

---

## 8. FAQ

**Does Pena guarantee a token will launch?**
No. Pena prices what a token would be worth *if* one launches, and how likely that is from the peers' record. No venue on the board is promised a token.

**Is this financial advice?**
No. It is a decision tool with its workings shown. The verdicts are the output of a stated model on public data, and the model's error is printed next to its answers.

**Why is Bumpin Trade the top pick and not Phoenix?**
Phoenix is rank 1 by implied value ($13.17M, the biggest). The top pick is the FARM row with the highest net per hour, and that is Bumpin Trade at $98.34 an hour against Phoenix's $41.85. Biggest and best-paying are different questions.

**Why is a venue I know not on the board?**
Either it already has a token (check the live-token tab, 22 rows), it is below the $100K TVL watchlist floor, it recorded no TVL, or it is one of the five sunset venues that are never used as comparators (FlashTrade, Adrena, Zeta, Mango V3, Mango V4).

**How fresh is the data?**
The board is rebuilt every morning at 07:00 WIB from DeFiLlama and CoinGecko. The snapshot date is printed at the top of the web app and in the data files. Today it is 4 December 2026.

**Can I search for a meme coin?**
No. Pena only covers perps venues. `/check` for anything else answers that it does not know the place, and SOL itself is answered as Solana's native token, not a venue.

**Does the bot trade for me or move money?**
No. The bot only answers questions. It never asks for a wallet, a seed phrase, or a signature.

**What do FARM, MARGINAL, and SKIP mean?**
FARM: the modelled net beats the T-bill return plus $25 an hour, so the farm pays. MARGINAL: the net is positive but does not clear that bar. SKIP: the net is zero or negative, the drop does not cover the fees.

**What is the deposit rule?**
0.05% of the venue's TVL, between $50 and $2,000, plus one deepen top-up ($50 if the base deposit is $150 or more, otherwise $25). The sliders on the web app let you test a different deposit.

**Is Pena free?**
Yes. The web app and the bot are free, with no account and no wallet connection.

**What hackathon is this for?**
The Solana Perps and Prediction Markets Hackathon, Perps vertical, category "Trading: bots and agents". Submission deadline 9 December 2026, 04:00 WIB. Prize pool $51,000. Judges: World, Phoenix, Solflare.

---

## Appendix: the full board, 4 December 2026

Snapshot 4 December 2026, model pena-1, board checksum `d176804e…`. 17 pre-token venues, 4 FARM / 13 MARGINAL / 0 SKIP. Rank ranges are the 10th-90th percentile across 200 bootstrap refits.

| # | Venue | Verdict | Net | $/hour | Implied value | Token odds | TVL | Rank range |
|---|---|---|---|---|---|---|---|---|
| 1 | Phoenix Perp | FARM | $76.58 | $41.85 | $13,166,339 | 34% | $24,212,341 | 1-1 |
| 2 | TurboFlow Perps | FARM | $163.33 | $97.80 | $7,675,375 | 37% | $6,688,176 | 2-2 |
| 3 | Bumpin Trade | FARM | $164.23 | $98.34 | $4,608,668 | 37% | $3,766,095 | 3-4 |
| 4 | BULK | FARM | $90.91 | $45.46 | $4,555,750 | 34% | $7,070,564 | 3-4 |
| 5 | Pascal | MARGINAL | $27.60 | $13.80 | $785,397 | 32% | $1,656,124 | 5-9 |
| 6 | Wasabi Perps | MARGINAL | $30.34 | $18.17 | $695,064 | 48% | $323,968 | 5-6 |
| 7 | Lavarage | MARGINAL | $24.11 | $14.44 | $564,394 | 48% | $344,462 | 6-7 |
| 8 | TRUE DEX | MARGINAL | $20.11 | $10.06 | $538,674 | 34% | $659,721 | 7-8 |
| 9 | 01 | MARGINAL | $9.40 | $5.63 | $211,627 | 48% | $110,240 | 8-9 |
| 10 | Cardboard Trade | MARGINAL | $2.81 | $1.40 | $63,441 | 34% | $76,441 | 10-10 |
| 11 | Olive Exchange Perps | MARGINAL | $1.79 | $0.89 | $17,882 | 34% | $28,138 | 11-11 |
| 12 | Defx | MARGINAL | $8.65 | $5.18 | $1,552 | 48% | $815 | 12-13 |
| 13 | Chest Finance | MARGINAL | $5.26 | $3.15 | $1,390 | 52% | $1,104 | 12-14 |
| 14 | Seeryx | MARGINAL | $2.87 | $1.43 | $766 | 32% | $910 | 13-14 |
| 15 | Bubblegum | MARGINAL | $2.85 | $1.42 | $83 | 32% | $99 | 15-15 |
| 16 | Rush Sports | MARGINAL | $3.19 | $1.74 | $21 | 32% | $24 | 16-16 |
| 17 | Pokeliquid | MARGINAL | $4.61 | $2.76 | $3 | 39% | $3 | 17-17 |

The 22 live-token protocols set aside as priced comparators: Jupiter Perps ($778.6M market cap), GMX Solana ($89.1M), Mango V4/V3 ($35.2M), Dual ($15.3M), Drift ($7.07M), Parcl V2/V3 ($4.02M), PRDT ($2.39M), Ribbon ($1.05M), HXRO ($972K), Divvy ($192K), Zeta ($120K), FlashTrade ($85K), Adrena ($43K), Exotic ($31.6K), and PsyOptions, Hedgehog, Mooncake, Bust, DropCopy, Synthetify (market cap not reported).

**Model constants (pena-1):** 42 tokenised peers; leave-one-out miss x4.12 (flat x5.76); walk-forward miss x2.63 (flat x10.18); terms kept 5 of 6 (flat median, size curve, 7-day growth, category effect, age; chain count rejected); token odds Brier 0.218 in-sample, 0.241 held out, base 0.245; 20 of 47 peers launched (base rate 42.55%); range honesty P25-P75 47.6% LOO / 42.9% WF, P10-P90 76.2% LOO / 71.4% WF; bootstrap 200 refits, seed 20261203; deposit 0.05% of TVL ($50-$2,000); drop share 7%; T-bill 4%; time valued at $25 an hour; default horizon 8 weeks.

**Links:** web app https://pena-beta.vercel.app/ · bot https://t.me/penasol_bot · source https://github.com/SlametKoplingg/pena · docs https://pena-beta.vercel.app/docs/

*Pena is a decision tool built on public data. It is not financial advice, and it never promises that any token will launch.*
