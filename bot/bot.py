#!/usr/bin/env python3
"""Telegram bot for Pena — the Solana perps radar (Solana hackathon project).

Reads a board of Solana perps protocols (board.json, produced by the
model builder) and answers plain-English questions about it:

  /start  - short intro + button menu (top / check / farm / board / help)
  /help   - list of commands
  /top    - today's top pick: name, verdict, profit per hour, one reason
  /check <name or slug> - verdict card for one protocol
  /farm <name or slug>  - full 10-step farm plan with cost + time per step

Buttons are inline keyboards on the bot's own messages: tapping Top Pick,
Check, Farm Plan, Board, Help, Docs or Refresh edits the same message,
and the venue picker lists all ranked venues in a 2-column grid. The Web
button is a URL button (opens https://pena-beta.vercel.app/ in the
browser); Docs is a placeholder until the docs are written at the end
with the video + pitch deck. Callback queries are answered
(answerCallbackQuery) so the loading spinner goes away. Check/farm taps
count against the same rate limit as the /check and /farm commands;
top/help/board/docs/refresh/menu taps never count.

Polling is raw getUpdates over HTTPS (long-poll 25 s), the same pattern
proven by the agenttrueai bot (cortensor-hackathon/bot/bot.py): no
framework, no webhook, one small file. The token comes ONLY from the
registered connector custom.telegram-bot-pena, through its helper
(custom.telegram-bot-pena/bin/telegram.py), which swaps a surrogate for
the real token at request time. The token never appears in this repo,
in any file, or in the environment.

Board lookup order:
  1. $BOARD_PATH (if set)
  2. ../data/board.json (project data dir, written by the model builder)
  3. bot/board.json (copy next to this file)
  4. bot/fixture-board.json (example data, so the bot works offline)

Run (the token is held by the registered connector, never in the
environment):
  python3 bot.py

Smoke test (no token, no network):
  python3 bot.py --once --dry-run     # prints /top, /check, /farm from fixture
  python3 test_format.py              # offline formatting checks

Log: bot/bot.log (no secrets). Offset: bot/offset.txt.
Rate-limit state: bot/ratelimit.json (survives restarts).
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
import traceback

# Token via the registered connector custom.telegram-bot-pena: the helper
# swaps a surrogate for the real token at request time. The surrogate is
# used raw (never URL-quoted) or Sentinel cannot match it.
sys.path.insert(0, "/home/hatch/workspace/custom-connectors/custom.telegram-bot-pena/bin")
import telegram as tg  # noqa: E402  (connector helper; token via surrogate)

BOT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(BOT_DIR)
LOG_PATH = os.path.join(BOT_DIR, "bot.log")
OFFSET_PATH = os.path.join(BOT_DIR, "offset.txt")
RATE_LIMIT_PATH = os.path.join(BOT_DIR, "ratelimit.json")
FIXTURE_PATH = os.path.join(BOT_DIR, "fixture-board.json")

MAX_MESSAGE = 4000  # Telegram limit is 4096; keep a margin
POLL_TIMEOUT = 25   # seconds (long-poll)
POLL_ERROR_SLEEP = 5

# Spam protection, same shape as agenttrueai (cooldown per chat + daily
# max per chat), numbers tuned for this bot: answers here are instant
# (the board is a local file, no slow model call), so the cooldown is
# shorter and the daily cap is higher. /start, /help and /top are never
# limited; only /check and /farm count. Refusals cost no quota.
COOLDOWN_SECONDS = 60        # 1 check/farm per minute per chat
DAILY_MAX_CHECKS = 50        # max 50 checks/farms per chat per 24 h (rolling)
DAY_SECONDS = 24 * 3600

VERDICT_EMOJI = {
    "FARM": "\u2705",
    "MARGINAL": "\u26a0\ufe0f",
    "SKIP": "\u274c",
}

HELP_TEXT = (
    "Hello! I'm Pena, the Solana perps radar bot.\n\n"
    "I rank Solana perps places by what they are worth to you, "
    "in plain words.\n\n"
    "Commands:\n"
    "/top - today's top pick\n"
    "/check <name> - verdict card for one place, e.g. /check drift\n"
    "/farm <name> - full 10-step plan, e.g. /farm jupiter-perps\n"
    "/help - this list\n\n"
    "Tip: send /start for the button menu.\n\n"
    "Verdicts: FARM means worth doing, MARGINAL means only just worth it, "
    "SKIP means not worth it right now."
)

START_TEXT = (
    "Hello! I'm Pena, the Solana perps radar bot.\n\n"
    "I look at the perps places on Solana and tell you, in plain words, "
    "which ones are worth your time and which ones are not.\n\n"
    "Try /top to see today's best pick, or /check <name> for one place, "
    "for example /check drift.\n\n"
    "Tap a button below, or type a command.\n\n"
    "Type /help to see everything I can do."
)

UNKNOWN_COMMAND_TEXT = (
    "Unknown command. Type /help to see what I can do, "
    "or try /top for today's best pick."
)

NON_TEXT_TEXT = (
    "Sorry, I can only read text messages. "
    "Try /top, or /check <name>, for example /check drift."
)

NOT_FOUND_TEXT = (
    "I don't know that place. Try one of these: {names}.\n"
    "Example: /check drift"
)

NATIVE_TOKEN_TEXT = (
    "SOL is Solana's native token, not a perps venue — so there is no "
    "farm verdict for it here. The board only ranks perps venues.\n\n"
    "Try /top for today's best pre-token pick, or /check <venue name>, "
    "for example /check drift."
)

DOCS_TEXT = (
    "Docs: https://pena-beta.vercel.app/docs/ — the full guide to Pena, "
    "in English. For now, see the web or /help."
)

WEB_URL = "https://pena-beta.vercel.app/"
DOCS_URL = "https://pena-beta.vercel.app/docs/"

def _is_native_token_query(query: str) -> bool:
    """True when the user asked about SOL / Solana itself (the native
    token), not about a perps venue."""
    return (query or "").strip().lower() in ("sol", "solana")


# ---------------------------------------------------------------- logging

def log(msg: str) -> None:
    line = f"{time.strftime('%Y-%m-%d %H:%M:%S')} {msg}\n"
    try:
        with open(LOG_PATH, "a", encoding="utf-8") as handle:
            handle.write(line)
    except OSError:
        pass
    print(line, end="", flush=True)


# ---------------------------------------------------------------- board

def board_search_paths() -> list[str]:
    paths: list[str] = []
    env_path = os.environ.get("BOARD_PATH")
    if env_path:
        paths.append(env_path)
    paths.append(os.path.join(PROJECT_DIR, "data", "board.json"))
    paths.append(os.path.join(BOT_DIR, "board.json"))
    paths.append(FIXTURE_PATH)
    return paths


def load_board(path: str | None = None) -> dict:
    """Load the board. Returns {"rows": [...]} sorted by rank.

    With an explicit path, that file must exist. Without one, the first
    file found in board_search_paths() is used.
    """
    candidates = [path] if path else board_search_paths()
    for candidate in candidates:
        if candidate and os.path.isfile(candidate):
            with open(candidate, encoding="utf-8") as handle:
                data = json.load(handle)
            rows = data.get("rows", []) if isinstance(data, dict) else data
            rows = sorted(rows, key=lambda r: r.get("rank", 999))
            live = data.get("live", []) if isinstance(data, dict) else []
            log(f"[board] loaded {len(rows)} rows from {candidate}")
            return {"rows": rows, "live": live, "source": candidate}
    raise FileNotFoundError(
        "No board file found. Tried: " + ", ".join(c for c in candidates if c)
    )


def _matchable(text: str) -> str:
    """Name/slug with the chain word 'solana' removed, so a query can't
    match a venue only through the chain name (e.g. 'sol' must not match
    'GMX Solana' — SOL is the native token, not a venue)."""
    return str(text or "").lower().replace("solana", "").strip("- ").strip()


def find_protocol(board: dict, query: str) -> dict | None:
    """Find one row by slug or name (case-insensitive, substring match).

    Exact slug/name match wins; otherwise the first row whose slug or
    name contains the query wins. A match that comes only from the word
    'solana' in the name/slug does not count.
    """
    query = (query or "").strip().lower()
    if not query:
        return None
    rows = board.get("rows", [])
    for row in rows:
        if query in (str(row.get("slug", "")).lower(), str(row.get("name", "")).lower()):
            return row
    for row in rows:
        if query in _matchable(row.get("slug", "")) or query in _matchable(row.get("name", "")):
            return row
    return None


def find_live(board: dict, query: str) -> dict | None:
    """Same match on the live-token rows (venues that already have a token)."""
    query = (query or "").strip().lower()
    if not query:
        return None
    rows = board.get("live", [])
    for row in rows:
        if query in (str(row.get("slug", "")).lower(), str(row.get("name", "")).lower()):
            return row
    for row in rows:
        if query in _matchable(row.get("slug", "")) or query in _matchable(row.get("name", "")):
            return row
    return None


def format_live(row: dict) -> str:
    """Short card for a venue that already has a token: priced, not a farm."""
    mcap = row.get("mcap_usd")
    tvl = row.get("tvl_usd") or 0
    ratio = f"{mcap / tvl:.2f}×" if mcap is not None and tvl else "n/a"
    change = row.get("change_7d")
    change_s = f"{change:+.1f}% in 7 days" if isinstance(change, (int, float)) else "7-day change unknown"
    lines = [
        f"{row.get('name', '?')} — already has a token, so this is not a farm.",
        "",
        f"TVL locked: {fmt_usd(tvl)}",
        f"Token market cap: {fmt_usd(mcap)}",
        f"Cap / TVL: {ratio}",
        f"TVL trend: {change_s}",
        "",
        "It is priced already — the board only ranks places with no token yet.",
        "See the top pre-token pick: /top",
    ]
    return "\n".join(lines)[:MAX_MESSAGE]


def protocol_names(board: dict) -> str:
    return ", ".join(row.get("name", "?") for row in board.get("rows", []))


# ---------------------------------------------------------------- formatting

def fmt_usd(value) -> str:
    """$1,450,000 -> $1.45M ; $432 -> $432 ; -$18 -> -$18."""
    try:
        value = float(value)
    except (TypeError, ValueError):
        return "?"
    sign = "-" if value < 0 else ""
    value = abs(value)
    if value >= 1_000_000:
        return f"{sign}${value / 1_000_000:g}M"
    if value >= 1_000:
        return f"{sign}${value / 1_000:g}K"
    if value == int(value):
        return f"{sign}${int(value)}"
    return f"{sign}${value:.2f}"


def fmt_money(value) -> str:
    """Small money with cents: 1.8 -> $1.80 ; 432 -> $432 ; -18 -> -$18."""
    try:
        value = float(value)
    except (TypeError, ValueError):
        return "?"
    sign = "-" if value < 0 else ""
    value = abs(value)
    if value == int(value):
        return f"{sign}${int(value)}"
    return f"{sign}${value:.2f}"


def fmt_minutes(total_minutes: int) -> str:
    if total_minutes < 60:
        return f"~{total_minutes} min"
    hours = total_minutes // 60
    minutes = total_minutes % 60
    if minutes == 0:
        return f"~{hours}h"
    return f"~{hours}h {minutes}m"


def verdict_line(row: dict) -> str:
    verdict = str(row.get("verdict", "?")).upper()
    emoji = VERDICT_EMOJI.get(verdict, "")
    return f"{emoji} {verdict}" if emoji else verdict


def format_top(board: dict) -> str:
    """Today's top pick: name, verdict, profit per hour, one plain reason.

    The top pick is the FARM row with the highest net profit per hour — the
    same rule the web app uses (not rank 1 by implied value: Phoenix is rank
    1 but its net per hour is lower than Bumpin's). Falls back to all rows
    when nothing is FARM.
    """
    rows = board.get("rows", [])
    if not rows:
        return "The board is empty right now — please try again later."
    farm = [r for r in rows if str(r.get("verdict", "")).upper() == "FARM"]
    pool = farm if farm else rows
    top = max(pool, key=lambda r: float(r.get("net_per_hour_usd") or 0))
    lines = [
        f"Top pick today: {top.get('name', '?')}",
        f"Verdict: {verdict_line(top)}",
        f"Profit: {fmt_money(top.get('net_per_hour_usd'))} per hour "
        f"({fmt_money(top.get('net_usd'))} total)",
        "",
        str(_why(top)).strip(),
        "",
        f"See the full plan: /farm {top.get('slug', '')}",
    ]
    return "\n".join(lines)[:MAX_MESSAGE]


def format_board(board: dict) -> str:
    """One line per ranked venue: rank, name, verdict. For the Board button."""
    rows = board.get("rows", [])
    if not rows:
        return "The board is empty right now — please try again later."
    lines = [f"Board — {len(rows)} places ranked by the model:", ""]
    for row in rows:
        lines.append(
            f"{row.get('rank', '?')}. {row.get('name', '?')} — {verdict_line(row)}"
        )
    lines.append("")
    lines.append("Tap Check in the menu for one place's verdict card.")
    return "\n".join(lines)[:MAX_MESSAGE]


def _norm_steps(row: dict) -> list[dict]:
    """Model steps carry {text, title, ...}; the fixture carried {n, action}.
    Normalise both to {n, action, cost_usd, minutes, ...} with n from position."""
    steps = row.get("farm_steps") or []
    out: list[dict] = []
    for i, s in enumerate(steps, start=1):
        out.append({
            "n": s.get("n") if isinstance(s.get("n"), int) else i,
            "action": str(s.get("action") or s.get("text") or s.get("title") or "?").strip(),
            "cost_usd": s.get("cost_usd", 0),
            "minutes": s.get("minutes", 0),
            "pool_url": s.get("pool_url"),
            "claim_url": s.get("claim_url"),
        })
    return out


def _first(row: dict, *keys: str):
    """First non-null value under any of the keys (board.json renamed fields)."""
    for k in keys:
        v = row.get(k)
        if v is not None:
            return v
    return None


def _venue_url(row: dict) -> str:
    """Row venue_url, else the first step's pool/claim URL (model layout)."""
    if row.get("venue_url"):
        return str(row["venue_url"])
    for s in row.get("farm_steps") or []:
        for k in ("pool_url", "claim_url"):
            if s.get(k):
                return str(s[k])
    return ""


def _why(row: dict) -> str:
    """Row why, else a plain sentence from name / TVL / odds / implied value."""
    why = str(row.get("why", "") or "").strip()
    if why:
        return why
    name = row.get("name", "This protocol")
    odds = float(row.get("token_odds", 0) or 0) * 100
    return (
        f"{name} holds {fmt_usd(row.get('tvl_usd'))} of TVL with no token yet. "
        f"The model gives it {odds:.0f}% token odds and an implied value of "
        f"{fmt_usd(row.get('implied_value_usd'))} if a token launches."
    )


def _farm_summary_lines(row: dict, max_lines: int = 5) -> list[str]:
    """Condense the 10 farm steps into a few short lines for /check."""
    steps = _norm_steps(row)
    if not steps:
        return ["No plan yet for this place."]
    groups: list[str] = []
    # Group steps in order: setup (1-3), open (4-7), close (8-10).
    buckets = [(1, 3, "Set up"), (4, 7, "Trade"), (8, 10, "Close out")]
    for start, end, label in buckets:
        part = [s for s in steps if start <= int(s.get("n", 0)) <= end]
        if not part:
            continue
        actions = "; ".join(_short_action(s) for s in part)
        groups.append(f"{label}: {actions}.")
    return groups[:max_lines]


def _short_action(step: dict) -> str:
    action = str(step.get("action") or step.get("text") or "").strip()
    if action and action[0].isupper():
        action = action[0].lower() + action[1:]
    return action.rstrip(".")


def format_check(board: dict, query: str) -> str:
    """Verdict card for one protocol."""
    if _is_native_token_query(query):
        return NATIVE_TOKEN_TEXT
    row = find_protocol(board, query)
    if row is None:
        live = find_live(board, query)
        if live is not None:
            return format_live(live)
        return NOT_FOUND_TEXT.format(names=protocol_names(board))
    steps = _norm_steps(row)
    total_cost = sum(float(s.get("cost_usd", 0) or 0) for s in steps)
    total_minutes = sum(int(s.get("minutes", 0) or 0) for s in steps)
    lines = [
        f"{row.get('name', '?')} — {verdict_line(row)}",
        "",
        f"Implied value: {fmt_usd(row.get('implied_value_usd'))}",
        f"Token odds: {float(row.get('token_odds', 0) or 0) * 100:.0f}%",
        f"Likely range: {fmt_usd(_first(row, 'range_p25_usd', 'range_p25'))} – "
        f"{fmt_usd(_first(row, 'range_p75_usd', 'range_p75'))}",
        f"Net: {fmt_money(row.get('net_usd'))} "
        f"({fmt_money(row.get('net_per_hour_usd'))} per hour)",
        f"Size on the venue: {fmt_usd(row.get('tvl_usd'))} locked",
        "",
        str(_why(row)).strip(),
        "",
        "Plan in short:",
    ]
    lines.extend(_farm_summary_lines(row))
    lines.append("")
    lines.append(
        f"Plan cost: {fmt_money(total_cost)} · time: {fmt_minutes(total_minutes)}"
    )
    lines.append(f"Full 10 steps: /farm {row.get('slug', '')}")
    venue = _venue_url(row)
    if venue:
        lines.append(f"Venue: {venue}")
    return "\n".join(lines)[:MAX_MESSAGE]


def format_farm(board: dict, query: str) -> str:
    """Full 10-step farm plan with cost + time per step and totals."""
    if _is_native_token_query(query):
        return NATIVE_TOKEN_TEXT
    row = find_protocol(board, query)
    if row is None:
        live = find_live(board, query)
        if live is not None:
            return format_live(live)
        return NOT_FOUND_TEXT.format(names=protocol_names(board))
    steps = _norm_steps(row)
    lines = [
        f"Farm plan: {row.get('name', '?')} — {verdict_line(row)}",
        "",
    ]
    total_cost = 0.0
    total_minutes = 0
    for step in steps:
        cost = float(step.get("cost_usd", 0) or 0)
        minutes = int(step.get("minutes", 0) or 0)
        total_cost += cost
        total_minutes += minutes
        lines.append(
            f"{step.get('n', '?')}. {step.get('action', '?')} "
            f"— {fmt_money(cost)}, {minutes} min"
        )
    lines.append("")
    lines.append(f"Total cost: {fmt_money(total_cost)}")
    lines.append(f"Total time: {fmt_minutes(total_minutes)}")
    lines.append(
        f"Expected net: {fmt_money(row.get('net_usd'))} "
        f"({fmt_money(row.get('net_per_hour_usd'))} per hour)"
    )
    venue = _venue_url(row)
    if venue:
        lines.append(f"Venue: {venue}")
    return "\n".join(lines)[:MAX_MESSAGE]


# ---------------------------------------------------------------- rate limit

def load_ratelimit() -> dict:
    try:
        with open(RATE_LIMIT_PATH, encoding="utf-8") as handle:
            data = json.load(handle)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_ratelimit(state: dict) -> None:
    try:
        with open(RATE_LIMIT_PATH, "w", encoding="utf-8") as handle:
            json.dump(state, handle)
    except OSError as exc:
        log(f"[ratelimit] failed to save state: {exc}")


def check_ratelimit(chat_id: int, now: float | None = None) -> str | None:
    """None = chat may run a check/farm; otherwise a refusal message.

    State: {"<chat_id>": {"last": <ts of last accepted check>,
                          "checks": [<ts of accepted checks, last 24 h>]}}.
    Only accepted checks are recorded; refusals cost no quota.
    """
    now = time.time() if now is None else now
    entry = load_ratelimit().get(str(chat_id)) or {}
    checks = [ts for ts in entry.get("checks", []) if now - ts < DAY_SECONDS]
    last = entry.get("last")
    if last is not None and now - last < COOLDOWN_SECONDS:
        wait_sec = math.ceil(COOLDOWN_SECONDS - (now - last))
        return (
            "Please wait a moment — you just ran a check. "
            f"Please try again in ~{wait_sec} second(s)."
        )
    if len(checks) >= DAILY_MAX_CHECKS:
        return (
            "You have reached the limit of 50 checks today. "
            "Please try again tomorrow."
        )
    return None


def record_check(chat_id: int, now: float | None = None) -> None:
    """Record an accepted check (call only when one really runs)."""
    now = time.time() if now is None else now
    state = load_ratelimit()
    key = str(chat_id)
    entry = state.get(key) or {}
    checks = [ts for ts in entry.get("checks", []) if now - ts < DAY_SECONDS]
    checks.append(now)
    state[key] = {"last": now, "checks": checks}
    state = {
        k: v
        for k, v in state.items()
        if v.get("checks") and now - v["checks"][-1] < DAY_SECONDS
    }
    save_ratelimit(state)


# ---------------------------------------------------------------- Telegram API

def main_menu_keyboard() -> dict:
    """Main menu: 5 rows (1 / 2 / 2 / 2 / 1). The Web and Docs buttons are
    URL buttons (open the site/docs in the browser); the rest are callbacks."""
    return {"inline_keyboard": [
        [{"text": "🏆 Top Pick", "callback_data": "top"}],
        [{"text": "🔍 Check", "callback_data": "check"},
         {"text": "🌱 Farm Plan", "callback_data": "farm"}],
        [{"text": "📋 Board", "callback_data": "board"},
         {"text": "❓ Help", "callback_data": "help"}],
        [{"text": "🌐 Web", "url": WEB_URL},
         {"text": "📄 Docs", "url": DOCS_URL}],
        [{"text": "🔄 Refresh", "callback_data": "refresh"}],
    ]}


def back_menu_keyboard() -> dict:
    """Single 'back to menu' button under result messages."""
    return {"inline_keyboard": [[
        {"text": "⬅️ Menu", "callback_data": "menu"},
    ]]}


def venue_picker_keyboard(board: dict, mode: str) -> dict:
    """2-column grid of every ranked venue, callback '<mode>:<slug>'.

    mode is 'check' or 'farm'. Each button carries the verdict emoji so
    the pick list already shows what is worth doing.
    """
    rows: list[list[dict]] = []
    current: list[dict] = []
    for row in board.get("rows", []):
        emoji = VERDICT_EMOJI.get(str(row.get("verdict", "")).upper(), "")
        name = str(row.get("name", "?"))
        label = f"{emoji} {name}" if emoji else name
        current.append({
            "text": label,
            "callback_data": f"{mode}:{row.get('slug', '')}",
        })
        if len(current) == 2:
            rows.append(current)
            current = []
    if current:
        rows.append(current)
    rows.append([{"text": "⬅️ Menu", "callback_data": "menu"}])
    return {"inline_keyboard": rows}


def parse_callback(data: str) -> tuple[str, str]:
    """Split callback data 'action' or 'action:arg' into (action, arg)."""
    data = (data or "").strip()
    if ":" in data:
        action, arg = data.split(":", 1)
        return action.strip().lower(), arg.strip()
    return data.lower(), ""


def api_call(method: str, payload: dict | None = None) -> dict:
    """Call the Telegram Bot API through the connector helper.

    The helper builds the URL with the raw surrogate (never URL-quoted)
    and the runtime swaps in the real token. Raises on HTTP errors;
    callers already catch and log them.
    """
    return tg._call(method, payload or {})


def send_message(chat_id: int, text: str,
                 reply_markup: dict | None = None) -> bool:
    payload: dict = {"chat_id": chat_id, "text": text[:MAX_MESSAGE]}
    if reply_markup is not None:
        payload["reply_markup"] = reply_markup
    try:
        result = api_call("sendMessage", payload)
    except Exception as exc:  # noqa: BLE001 - log, never kill the loop
        log(f"[send] failed to chat {chat_id}: {type(exc).__name__}: {exc}")
        return False
    if not result.get("ok"):
        log(f"[send] Telegram refused send to chat {chat_id}: {result}")
        return False
    return True


def edit_message_text(chat_id: int, message_id: int, text: str,
                      reply_markup: dict | None = None) -> bool:
    """Edit a message the bot sent (callback results). Returns False when
    the edit did not go through — except 'message is not modified', which
    means the message already shows this content, so it counts as done."""
    payload: dict = {
        "chat_id": chat_id,
        "message_id": message_id,
        "text": text[:MAX_MESSAGE],
    }
    if reply_markup is not None:
        payload["reply_markup"] = reply_markup
    try:
        result = api_call("editMessageText", payload)
    except Exception as exc:  # noqa: BLE001 - log, never kill the loop
        body = ""
        try:
            import urllib.error
            if isinstance(exc, urllib.error.HTTPError):
                body = exc.read().decode("utf-8", "replace")
        except Exception:  # noqa: BLE001 - best effort only
            pass
        if "message is not modified" in body:
            return True
        log(f"[edit] failed for chat {chat_id} msg {message_id}: "
            f"{type(exc).__name__}: {exc}")
        return False
    if not result.get("ok"):
        if "message is not modified" in str(result.get("description", "")):
            return True
        log(f"[edit] Telegram refused edit for chat {chat_id} "
            f"msg {message_id}: {result}")
        return False
    return True


def answer_callback(callback_query_id: str, text: str | None = None,
                    show_alert: bool = False) -> bool:
    """Answer a callback query so Telegram clears the loading spinner.
    With show_alert the text pops up (used for rate-limit refusals)."""
    payload: dict = {"callback_query_id": callback_query_id}
    if text:
        payload["text"] = text[:200]
    if show_alert:
        payload["show_alert"] = True
    try:
        result = api_call("answerCallbackQuery", payload)
    except Exception as exc:  # noqa: BLE001 - log, never kill the loop
        log(f"[callback] answer failed: {type(exc).__name__}: {exc}")
        return False
    return bool(result.get("ok"))


# ---------------------------------------------------------------- updates

def handle_command(board: dict, chat_id: int, text: str) -> None:
    """Route one text message. Sends its own replies."""
    parts = text.split(None, 1)
    command = parts[0].lower().split("@")[0]  # strip @BotName suffix
    arg = parts[1].strip() if len(parts) > 1 else ""

    if command in ("/start", "/help"):
        log(f"[cmd] {command} from chat {chat_id}")
        if command == "/start":
            send_message(chat_id, START_TEXT, main_menu_keyboard())
        else:
            send_message(chat_id, HELP_TEXT)
        return

    if command == "/top":
        log(f"[cmd] /top from chat {chat_id}")
        send_message(chat_id, format_top(board))
        return

    if command in ("/check", "/farm"):
        if not arg:
            send_message(
                chat_id,
                f"Tell me which place, for example {command} drift.",
            )
            return
        refusal = check_ratelimit(chat_id)
        if refusal is not None:
            log(f"[ratelimit] refused {command} from chat {chat_id}")
            send_message(chat_id, refusal)
            return
        record_check(chat_id)
        log(f"[cmd] {command} {arg} from chat {chat_id}")
        reply = (format_check(board, arg) if command == "/check"
                 else format_farm(board, arg))
        send_message(chat_id, reply)
        return

    send_message(chat_id, UNKNOWN_COMMAND_TEXT)


def handle_callback(board: dict, callback_query: dict) -> dict:
    """Handle one callback_query update. Answers it (so Telegram clears
    the loading spinner), then edits the message it came from.

    Check/farm taps with a venue slug count against the same rate limit
    as the /check and /farm commands; a refusal pops up as an alert and
    costs no quota. Top/check/farm-picker/board/help/docs/refresh/menu
    taps never count. Returns the board (reloaded on refresh)."""
    data = str(callback_query.get("data") or "")
    query_id = str(callback_query.get("id") or "")
    message = callback_query.get("message") or {}
    chat = message.get("chat") or {}
    chat_id = chat.get("id")
    message_id = message.get("message_id")
    if not chat_id or not message_id:
        if query_id:
            answer_callback(query_id)
        return board
    action, arg = parse_callback(data)
    log(f"[callback] {data} from chat {chat_id}")

    # Rate-limited actions: check/farm with a venue slug.
    if action in ("check", "farm") and arg:
        refusal = check_ratelimit(chat_id)
        if refusal is not None:
            log(f"[ratelimit] refused callback {data} from chat {chat_id}")
            answer_callback(query_id, refusal, show_alert=True)
            return board
        record_check(chat_id)
        reply = (format_check(board, arg) if action == "check"
                 else format_farm(board, arg))
        answer_callback(query_id)
        if not edit_message_text(chat_id, message_id, reply,
                                 back_menu_keyboard()):
            send_message(chat_id, reply, back_menu_keyboard())
        return board

    # Actions that never count against the limit.
    if action == "top":
        text, kb = format_top(board), back_menu_keyboard()
    elif action == "check":
        text, kb = "Pick a place to check:", venue_picker_keyboard(board, "check")
    elif action == "farm":
        text, kb = "Pick a place for its farm plan:", venue_picker_keyboard(board, "farm")
    elif action == "board":
        text, kb = format_board(board), back_menu_keyboard()
    elif action == "help":
        text, kb = HELP_TEXT, back_menu_keyboard()
    elif action == "docs":
        text, kb = DOCS_TEXT, back_menu_keyboard()
    elif action == "refresh":
        try:
            board = load_board()
            log(f"[callback] board refreshed: {len(board['rows'])} rows "
                f"from {board['source']}")
        except (OSError, ValueError) as exc:
            log(f"[callback] refresh failed: {exc}")
            answer_callback(query_id, "Could not reload the board — showing the old one.")
            text, kb = START_TEXT, main_menu_keyboard()
            edit_message_text(chat_id, message_id, text, kb)
            return board
        text, kb = START_TEXT, main_menu_keyboard()
    elif action == "menu":
        text, kb = START_TEXT, main_menu_keyboard()
    else:
        answer_callback(query_id, "Unknown button — try /start.")
        return board
    answer_callback(query_id)
    if not edit_message_text(chat_id, message_id, text, kb):
        send_message(chat_id, text, kb)
    return board


def handle_update(board: dict, update: dict) -> dict:
    """Route one update (message or callback_query). Returns the board
    (reloaded when a refresh tap reloads it)."""
    if "callback_query" in update:
        return handle_callback(board, update["callback_query"])
    message = update.get("message") or {}
    chat = message.get("chat") or {}
    chat_id = chat.get("id")
    if not chat_id:
        return board
    text = message.get("text")
    if text is None:
        log(f"[update] non-text from chat {chat_id}")
        send_message(chat_id, NON_TEXT_TEXT)
        return board
    text = text.strip()
    if not text:
        return board
    if text.startswith("/"):
        handle_command(board, chat_id, text)
    else:
        send_message(
            chat_id,
            "Send a command to get started — try /top, or /check drift.\n"
            "Type /help to see everything I can do.",
        )
    return board


def load_offset() -> int | None:
    try:
        with open(OFFSET_PATH, encoding="utf-8") as handle:
            value = handle.read().strip()
        return int(value) if value else None
    except (OSError, ValueError):
        return None


def save_offset(offset: int) -> None:
    with open(OFFSET_PATH, "w", encoding="utf-8") as handle:
        handle.write(str(offset))


def poll_once(board: dict, offset: int | None) -> tuple[int | None, dict]:
    """One getUpdates round. Returns (offset, board) — the board can be
    reloaded by a refresh tap inside handle_update."""
    payload: dict = {"timeout": POLL_TIMEOUT}
    if offset is not None:
        payload["offset"] = offset
    result = api_call("getUpdates", payload)
    if not result.get("ok"):
        log(f"[poll] getUpdates not ok: {result}")
        return offset, board
    for update in result.get("result") or []:
        update_id = update.get("update_id")
        if update_id is None:
            continue
        # Save the offset BEFORE handling: if we crash mid-reply, the
        # update is lost (not double-processed); the user can send again.
        new_offset = update_id + 1
        save_offset(new_offset)
        offset = new_offset
        try:
            board = handle_update(board, update)
        except Exception as exc:  # noqa: BLE001 - one update must not kill the bot
            log(f"[update] error on update {update_id}: {type(exc).__name__}: {exc}")
            log(traceback.format_exc(limit=3))
    return offset, board


def dry_run(board: dict) -> int:
    """Offline demo: print what /top, /check and /farm would reply, plus
    the button menu, the venue picker and the board summary."""
    print("=== /top ===")
    print(format_top(board))
    print("\n=== /start menu ===")
    print(json.dumps(main_menu_keyboard(), indent=2))
    print("\n=== venue picker (check) ===")
    kb = venue_picker_keyboard(board, "check")
    n_buttons = sum(len(row) for row in kb["inline_keyboard"])
    print(f"{n_buttons} buttons in {len(kb['inline_keyboard'])} rows "
          f"(venues + back-to-menu)")
    print("\n=== /board ===")
    print(format_board(board))
    print("\n=== /check drift ===")
    print(format_check(board, "drift"))
    print("\n=== /farm jupiter-perps ===")
    print(format_farm(board, "jupiter-perps"))
    print("\n=== /check nosuchplace ===")
    print(format_check(board, "nosuchplace"))
    print("\n=== /check SOL ===")
    print(format_check(board, "SOL"))
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        prog="bot", description="Pena Telegram bot")
    parser.add_argument("--once", action="store_true",
                        help="one poll round, then exit")
    parser.add_argument("--run-seconds", type=int, default=None,
                        help="stop after N seconds")
    parser.add_argument("--dry-run", action="store_true",
                        help="print sample replies from the board and exit "
                             "(no token, no network)")
    parser.add_argument("--board", default=None,
                        help="board JSON path (default: auto-detect)")
    args = parser.parse_args(argv)

    try:
        board = load_board(args.board)
    except (OSError, ValueError) as exc:
        print(f"Cannot load board: {exc}", file=sys.stderr)
        return 1

    if args.dry_run:
        return dry_run(board)

    log("[start] Pena bot starting (token from connector custom.telegram-bot-pena)")
    log(f"[start] board: {board['source']} ({len(board['rows'])} rows)")
    offset = load_offset()
    log(f"[start] initial offset: {offset}")
    deadline = time.monotonic() + args.run_seconds if args.run_seconds else None
    try:
        while True:
            try:
                offset, board = poll_once(board, offset)
            except Exception as exc:  # noqa: BLE001 - poll failed, pause and continue
                log(f"[poll] error: {type(exc).__name__}: {exc}")
                time.sleep(POLL_ERROR_SLEEP)
            if args.once:
                break
            if deadline is not None and time.monotonic() >= deadline:
                break
    finally:
        log("[stop] bot stopped")
    return 0


if __name__ == "__main__":
    sys.exit(main())
