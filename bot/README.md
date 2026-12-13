# Pena — Telegram Bot

Bot Telegram for Pena — the Solana perps radar (Solana hackathon project).
It reads a board of Solana perps protocols and answers in plain English:
which places are worth your time, what they could be worth, and the exact
steps to farm them.

**Status: live as [@penasol_bot](https://t.me/penasol_bot)** (token held by
connector `custom.telegram-bot-pena`, never in any file). The bot answers
`/start` with a button menu; see "Buttons" below.

## What it does

| Command | Reply |
|---|---|
| `/start` | Short intro + button menu |
| `/help` | List of commands |
| `/top` | Today's top pick: name, verdict, profit per hour, one plain reason |
| `/check <name or slug>` | Verdict card: implied value, token odds, P25–P75 range, net + net/hour, 3–5 line plan summary, venue link |
| `/farm <name or slug>` | Full 10-step farm plan: cost + time per step, totals, expected net |

## Buttons

`/start` shows a 5-row menu (all plain English):

| Row | Buttons |
|---|---|
| 1 | 🏆 Top Pick (full width) |
| 2 | 🔍 Check · 🌱 Farm Plan |
| 3 | 📋 Board · ❓ Help |
| 4 | 🌐 Web (URL button → https://pena-beta.vercel.app/) · 📄 Docs |
| 5 | 🔄 Refresh (full width) |

- Check / Farm Plan open a 2-column venue picker (all 17 ranked venues,
  verdict emoji on each button); tapping one shows its verdict card /
  farm plan, with a ⬅️ Menu button back to the main menu.
- Board lists all 17 venues with verdicts. Help shows `/help`. Refresh
  reloads `board.json` from disk and shows the menu again.
- Docs is a placeholder for now ("Docs are still being written — check
  back soon."): the docs are written at the end, with the video + pitch
  deck, and the button then becomes a link to them.
- Check/farm taps count against the same rate limit as the commands
  (1/minute, max 50/day per chat); top/help/board/docs/refresh/menu taps
  never count, and a refused tap costs no quota.

Verdicts: **FARM** (worth doing), **MARGINAL** (only just worth it),
**SKIP** (not worth it right now). Names work too: `/check drift`,
`/check Jupiter Perps`, `/check jup` all find Jupiter Perps.

## Files

- `bot.py` — the bot (polling, commands, formatting, rate limit)
- `requirements.txt` — one dependency: `httpx`
- `fixture-board.json` — 6 example rows (Jupiter Perps, Drift, Zeta,
  Adrena, Flash, Phoenix) with the same shape as the real `board.json`,
  so the bot can be tested before the model builder finishes
- `test_format.py` — offline smoke test (no token, no network)
- `bot.log`, `offset.txt`, `ratelimit.json` — created at runtime, not
  committed (log has no secrets)

## Why raw polling, not python-telegram-bot

The agenttrueai bot (`~/workspace/cortensor-hackathon/bot/bot.py`) proved
this exact pattern in this environment: plain `getUpdates` long-polling,
one small file, no framework, no webhook, no async machinery. This bot
copies that shape (same offset-before-handling rule, same rate-limit
state file, same reply-size cap) and calls the API through the
custom.telegram-bot-pena connector helper, which swaps a surrogate for
the real token at request time — so the token never appears in any file.
One small file, easy to read, easy to debug — a framework would add
weight for commands that only read a local JSON file and reply with text.

## The board (data source)

The bot reads the board the model builder produces. Lookup order:

1. `$BOARD_PATH` (if set)
2. `../data/board.json` (project data dir — the model builder's output)
3. `bot/board.json` (a copy next to the bot)
4. `bot/fixture-board.json` (example data — fallback so the bot works
   offline)

One row looks like this (real board, `../data/board.json` — 17 rows + 22
live rows, snapshot 3 Dec 2026):

```json
{
  "rank": 1,
  "slug": "phoenix-perp",
  "name": "Phoenix Perp",
  "tvl_usd": 23948052,
  "implied_value_usd": 13410185,
  "token_odds": 0.3387,
  "range_p25": 3660361,
  "range_p75": 60290658,
  "verdict": "FARM",
  "net_usd": 78.91,
  "net_per_hour_usd": 43.12,
  "farm_steps": [
    {"title": "Set up a fresh wallet", "text": "Set up a fresh Solana wallet …", "when": "once", "cost_usd": 0, "minutes": 5, "time": "5 min", "pool_url": "https://phoenix.trade"}
  ]
}
```

Field notes: the model emits `range_p25`/`range_p75` (not `range_p25_usd`),
steps carry `text`/`title` (not `n`/`action` — the bot numbers them), there
is no `why` or `venue_url` per row (the bot writes the why-sentence from
name/TVL/odds and takes the venue from the first step's `pool_url`/
`claim_url`). `board.json` also carries a `live` array — `/check drift`
answers with a short priced-token card instead of "I don't know that
place". The fixture (`fixture-board.json`, old field names) is kept only
for the offline tests; the real board replaces it.

## Run it (offline test — no token needed)

From this directory:

```bash
python3 test_format.py        # formatting + lookup + rate-limit checks
python3 bot.py --dry-run      # print sample /top, /check, /farm replies
```

Both need nothing but Python 3.12 (stdlib only — live polling goes
through the connector helper, no extra dependency).

## Run it live (token from the connector)

The token is held by the registered connector `custom.telegram-bot-pena`
and never appears in the environment or any file. Just run:

```bash
python3 bot.py
```

Keep it running in the background:

```bash
nohup python3 bot.py > /tmp/perps-radar-bot.log 2>&1 &
echo $!   # note the PID
```

Stop it with `kill <PID>` (find it via `ps aux | grep '[b]ot/bot.py'`).
If the VM restarts, the bot dies with it — start it again with the
command above. Useful flags: `--once` (one poll round, then exit),
`--run-seconds N` (stop after N seconds), `--board <path>` (use a
specific board file).

## Going live — what is needed from the user

1. In Telegram, open **@BotFather**, send `/newbot`, follow the steps,
   and copy the token it gives.
2. Paste the token into the secure form for connector
   `custom.telegram-bot-pena` (never in chat or any file).
3. Run the bot with `python3 bot.py` (command above).
4. Send `/start` to the new bot in Telegram to confirm it answers.

No account signup, no hackathon submission, and no message is sent by
this bot until the token exists and the bot is started.

## Spam protection

Same shape as agenttrueai (cooldown per chat + daily max per chat),
numbers tuned for this bot — answers here are instant (the board is a
local file, no slow model call), so the limits are looser:

- **Cooldown:** 1 `/check` or `/farm` per minute per chat
- **Daily max:** 50 checks/farms per chat per 24 hours (rolling)
- `/start`, `/help`, `/top` are never limited; unknown commands and
  non-text messages are never limited either
- Refused requests cost no quota; state lives in `ratelimit.json`
  (survives restarts)

## Limits

- Replies are capped at 4000 characters (Telegram's limit is 4096).
- The bot processes updates one at a time; a crash mid-reply loses
  that one update (the offset is saved before handling, so nothing is
  answered twice — the user just sends the command again).
- The bot only reads the board file — it never trades, never moves
  funds, and never asks for a wallet.
- Submit deadline: 9 Dec 2026 04:00 WIB.
