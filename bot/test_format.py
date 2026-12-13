#!/usr/bin/env python3
"""Offline smoke test for the Solana Perps Radar bot.

No token, no network: loads bot/fixture-board.json and checks the
formatting + lookup logic behind /top, /check and /farm, plus the
rate limit. Run from the bot/ directory:

  python3 test_format.py

Exit code 0 = all checks passed.
"""

from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bot as botmod  # noqa: E402

FIXTURE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                       "fixture-board.json")

failures: list[str] = []


def check(name: str, condition: bool, detail: str = "") -> None:
    status = "PASS" if condition else "FAIL"
    print(f"[{status}] {name}" + (f" — {detail}" if detail and not condition else ""))
    if not condition:
        failures.append(name)


def main() -> int:
    board = botmod.load_board(FIXTURE)
    check("fixture loads 6 rows", len(board["rows"]) == 6,
          f"got {len(board['rows'])}")
    check("rows sorted by rank", [r["rank"] for r in board["rows"]] == [1, 2, 3, 4, 5, 6])

    # --- lookup ------------------------------------------------------
    check("find by slug", botmod.find_protocol(board, "drift")["name"] == "Drift")
    check("find by name", botmod.find_protocol(board, "Jupiter Perps")["slug"] == "jupiter-perps")
    check("find case-insensitive", botmod.find_protocol(board, "ZETA")["name"] == "Zeta")
    check("find by substring", botmod.find_protocol(board, "adre")["name"] == "Adrena")
    check("find unknown -> None", botmod.find_protocol(board, "nosuchplace") is None)
    check("find empty -> None", botmod.find_protocol(board, "  ") is None)

    # --- /top --------------------------------------------------------
    top = botmod.format_top(board)
    check("/top names Jupiter Perps", "Jupiter Perps" in top)
    check("/top verdict FARM", "FARM" in top)
    check("/top profit per hour", "$1.80 per hour" in top)
    check("/top one plain reason", "Biggest perps volume" in top)
    check("/top points to /farm", "/farm jupiter-perps" in top)
    check("/top under Telegram limit", len(top) <= botmod.MAX_MESSAGE)
    # /top is the FARM row with the highest net per hour — NOT rank 1 by
    # implied value. Here rank 1 (Phoenix, $43/h) is out-earned by rank 4
    # (Bumpin, $97/h), so /top must name Bumpin, matching the web app.
    top_board = {"rows": [
        {"rank": 1, "slug": "phoenix-perp", "name": "Phoenix Perp", "verdict": "FARM",
         "net_per_hour_usd": 43.12, "net_usd": 78.91, "farm_steps": [],
         "farm": {"deposit_usd": 2050}, "token_odds": 0.34},
        {"rank": 4, "slug": "bumpin-trade", "name": "Bumpin Trade", "verdict": "FARM",
         "net_per_hour_usd": 97.15, "net_usd": 162.24, "farm_steps": [],
         "farm": {"deposit_usd": 1843}, "token_odds": 0.37},
    ]}
    top2 = botmod.format_top(top_board)
    check("/top picks highest net/hour FARM, not rank 1", "Bumpin Trade" in top2 and "Phoenix Perp" not in top2.split("\n")[0])
    check("/top shows the winner's profit", "$97.15 per hour" in top2)
    # No FARM rows: /top falls back to the highest net/hour overall.
    no_farm = {"rows": [
        {"rank": 1, "slug": "a", "name": "A", "verdict": "MARGINAL",
         "net_per_hour_usd": 5.0, "net_usd": 10.0, "farm_steps": [],
         "farm": {"deposit_usd": 100}, "token_odds": 0.3},
        {"rank": 2, "slug": "b", "name": "B", "verdict": "MARGINAL",
         "net_per_hour_usd": 8.0, "net_usd": 16.0, "farm_steps": [],
         "farm": {"deposit_usd": 100}, "token_odds": 0.3},
    ]}
    top3 = botmod.format_top(no_farm)
    check("/top without FARM falls back to highest net/hour", top3.split("\n")[0].endswith("B"))

    # --- /check ------------------------------------------------------
    card = botmod.format_check(board, "drift")
    check("/check verdict FARM", "FARM" in card)
    check("/check implied value", "$980K" in card)
    check("/check token odds", "55%" in card)
    check("/check P25-P75 range", "$550K" in card and "$1.5M" in card)
    check("/check net + per hour", "$318" in card and "$1.35 per hour" in card)
    check("/check plan summary present", "Plan in short:" in card)
    check("/check plan summary <= 5 lines",
          len(botmod._farm_summary_lines(botmod.find_protocol(board, "drift"))) <= 5)
    check("/check venue link", "https://app.drift.trade" in card)
    check("/check points to /farm", "/farm drift" in card)
    check("/check under Telegram limit", len(card) <= botmod.MAX_MESSAGE)

    skip_card = botmod.format_check(board, "flash")
    check("/check SKIP verdict", "SKIP" in skip_card)
    check("/check negative net shown", "-$18" in skip_card)

    unknown = botmod.format_check(board, "nosuchplace")
    check("/check unknown lists names",
          "don't know that place" in unknown and "Drift" in unknown)

    # --- /farm -------------------------------------------------------
    farm = botmod.format_farm(board, "jupiter-perps")
    jup = botmod.find_protocol(board, "jupiter-perps")
    check("/farm has 10 steps",
          all(f"{n}." in farm for n in range(1, 11)))
    check("/farm step cost + time shown", "$5, 5 min" in farm)
    total_cost = sum(s["cost_usd"] for s in jup["farm_steps"])
    total_min = sum(s["minutes"] for s in jup["farm_steps"])
    check("/farm total cost math", f"Total cost: ${total_cost:g}" in farm,
          f"expected ${total_cost:g}")
    check("/farm total time math", f"Total time: ~{total_min // 60}h" in farm
          or f"Total time: ~{total_min} min" in farm,
          f"expected {total_min} min")
    check("/farm expected net", "$432" in farm and "$1.80 per hour" in farm)
    check("/farm venue link", "https://jup.ag/perps" in farm)
    check("/farm under Telegram limit", len(farm) <= botmod.MAX_MESSAGE)

    # every fixture row: 10 steps, totals add up, card renders
    for row in board["rows"]:
        steps = row.get("farm_steps") or []
        check(f"row {row['slug']}: 10 farm steps", len(steps) == 10,
              f"got {len(steps)}")
        text = botmod.format_farm(board, row["slug"])
        check(f"row {row['slug']}: farm renders", len(text) > 200)

    # --- money formatting --------------------------------------------
    check("fmt_usd 1.45M", botmod.fmt_usd(1450000) == "$1.45M")
    check("fmt_usd 820M", botmod.fmt_usd(820000000) == "$820M")
    check("fmt_usd 980K", botmod.fmt_usd(980000) == "$980K")
    check("fmt_usd negative", botmod.fmt_usd(-18) == "-$18")
    check("fmt_money cents", botmod.fmt_money(1.8) == "$1.80")
    check("fmt_money whole", botmod.fmt_money(432) == "$432")
    check("fmt_minutes hours", botmod.fmt_minutes(167) == "~2h 47m")
    check("fmt_minutes short", botmod.fmt_minutes(30) == "~30 min")

    # --- rate limit (pure logic, temp state file) --------------------
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        botmod.RATE_LIMIT_PATH = os.path.join(tmp, "ratelimit.json")
        now = 1_700_000_000.0
        check("ratelimit: first check allowed",
              botmod.check_ratelimit(123, now) is None)
        botmod.record_check(123, now)
        refusal = botmod.check_ratelimit(123, now + 30)
        check("ratelimit: cooldown blocks second check",
              refusal is not None and "wait" in refusal.lower())
        check("ratelimit: allowed after cooldown",
              botmod.check_ratelimit(123, now + 61) is None)
        for i in range(49):
            botmod.record_check(123, now + 61 + i * 61)
        check("ratelimit: daily cap blocks 51st check",
              botmod.check_ratelimit(123, now + 61 + 49 * 61 + 61) is not None)
        check("ratelimit: other chat unaffected",
              botmod.check_ratelimit(999, now) is None)

    # --- help / start -------------------------------------------------
    check("/help lists all commands",
          all(c in botmod.HELP_TEXT for c in ("/top", "/check", "/farm", "/help")))
    check("/start is plain English, no jargon",
          "perps" in botmod.START_TEXT.lower() and "FARM" not in botmod.START_TEXT)

    # --- main menu keyboard ------------------------------------------
    menu = botmod.main_menu_keyboard()
    kb_rows = menu["inline_keyboard"]
    check("menu has 5 rows", len(kb_rows) == 5, f"got {len(kb_rows)}")
    check("menu row widths 1/2/2/2/1",
          [len(r) for r in kb_rows] == [1, 2, 2, 2, 1],
          f"got {[len(r) for r in kb_rows]}")
    check("menu row 1 is Top Pick full width",
          kb_rows[0][0]["text"] == "🏆 Top Pick"
          and kb_rows[0][0]["callback_data"] == "top")
    check("menu row 2 is Check + Farm Plan",
          kb_rows[1][0]["callback_data"] == "check"
          and kb_rows[1][1]["callback_data"] == "farm")
    check("menu row 3 is Board + Help",
          kb_rows[2][0]["callback_data"] == "board"
          and kb_rows[2][1]["callback_data"] == "help")
    web_btn = kb_rows[3][0]
    check("menu row 4 Web is a URL button to pena-beta.vercel.app",
          web_btn["text"] == "🌐 Web"
          and web_btn.get("url") == "https://pena-beta.vercel.app/"
          and "callback_data" not in web_btn)
    check("menu row 4 Docs is a URL button to pena-beta.vercel.app/docs/",
          kb_rows[3][1]["text"] == "📄 Docs"
          and kb_rows[3][1].get("url") == "https://pena-beta.vercel.app/docs/"
          and "callback_data" not in kb_rows[3][1])
    check("menu row 5 is Refresh full width",
          kb_rows[4][0]["text"] == "🔄 Refresh"
          and kb_rows[4][0]["callback_data"] == "refresh")
    all_cb = [b.get("callback_data", "") for r in kb_rows for b in r]
    check("all callback_data <= 64 bytes",
          all(len(c.encode("utf-8")) <= 64 for c in all_cb))

    # --- venue picker -------------------------------------------------
    picker = botmod.venue_picker_keyboard(board, "check")
    p_rows = picker["inline_keyboard"]
    venue_btns = [b for r in p_rows[:-1] for b in r]
    check("picker has one button per ranked venue (fixture: 6)",
          len(venue_btns) == 6, f"got {len(venue_btns)}")
    check("picker venue rows are 2 columns",
          all(len(r) == 2 for r in p_rows[:-1]))
    check("picker callbacks are check:<slug> in board order",
          [b["callback_data"] for b in venue_btns]
          == [f"check:{r['slug']}" for r in board["rows"]])
    check("picker ends with back-to-menu button",
          p_rows[-1][0]["text"] == "⬅️ Menu"
          and p_rows[-1][0]["callback_data"] == "menu")
    farm_picker = botmod.venue_picker_keyboard(board, "farm")
    farm_btns = [b for r in farm_picker["inline_keyboard"][:-1] for b in r]
    check("farm picker callbacks are farm:<slug>",
          all(b["callback_data"].startswith("farm:") for b in farm_btns))
    real = botmod.load_board()
    real_picker = botmod.venue_picker_keyboard(real, "check")
    real_btns = [b for r in real_picker["inline_keyboard"][:-1] for b in r]
    check("picker on the real board has 17 venue buttons",
          len(real_btns) == 17, f"got {len(real_btns)}")

    # --- board summary ------------------------------------------------
    summary = botmod.format_board(board)
    check("board summary lists every fixture venue",
          all(r["name"] in summary for r in board["rows"]))
    check("board summary says 6 places", "6 places" in summary)
    check("board summary under Telegram limit", len(summary) <= botmod.MAX_MESSAGE)

    # --- callback data parsing ----------------------------------------
    check("parse_callback check:drift",
          botmod.parse_callback("check:drift") == ("check", "drift"))
    check("parse_callback farm:jupiter-perps",
          botmod.parse_callback("farm:jupiter-perps") == ("farm", "jupiter-perps"))
    check("parse_callback top has no arg",
          botmod.parse_callback("top") == ("top", ""))
    check("parse_callback menu", botmod.parse_callback("menu") == ("menu", ""))
    check("parse_callback docs", botmod.parse_callback("docs") == ("docs", ""))

    # --- SOL is the native token, not a venue -------------------------
    sol_card = botmod.format_check(board, "SOL")
    check("/check SOL answers native token, not a venue",
          "native token" in sol_card and "GMX" not in sol_card)
    check("/check solana answers native token",
          "native token" in botmod.format_check(board, "solana"))
    check("/farm SOL answers native token",
          "native token" in botmod.format_farm(board, "SOL"))
    check("find jup still works",
          botmod.find_protocol(board, "jup")["slug"] == "jupiter-perps")
    check("find drift still works",
          botmod.find_protocol(board, "drift")["name"] == "Drift")
    check("find phoenix still works",
          botmod.find_protocol(board, "phoenix")["name"] == "Phoenix")
    gmx_card = botmod.format_check(real, "gmx")
    check("find gmx still works on the real board (live card)",
          "GMX Solana" in gmx_card and "already has a token" in gmx_card)

    # --- callback flow (mocked Telegram API, no network) --------------
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        botmod.RATE_LIMIT_PATH = os.path.join(tmp, "ratelimit.json")
        calls: list[tuple[str, dict]] = []

        def fake_api_call(method, payload=None):
            calls.append((method, payload or {}))
            return {"ok": True, "result": True}

        botmod.api_call = fake_api_call

        def fake_query(qid, data, chat_id=123, message_id=10):
            return {"id": qid, "data": data,
                    "message": {"chat": {"id": chat_id},
                                "message_id": message_id}}

        def edits():
            return [p for m, p in calls if m == "editMessageText"]

        def answers():
            return [p for m, p in calls if m == "answerCallbackQuery"]

        flow_board = board
        flow_board = botmod.handle_callback(flow_board, fake_query("q1", "menu"))
        check("callback menu: spinner answered",
              answers()[-1]["callback_query_id"] == "q1")
        check("callback menu: edits back to main menu",
              edits()[-1]["text"] == botmod.START_TEXT
              and edits()[-1]["reply_markup"] == botmod.main_menu_keyboard())

        flow_board = botmod.handle_callback(flow_board, fake_query("q2", "top"))
        check("callback top: edits top pick with menu button",
              "Top pick today" in edits()[-1]["text"]
              and edits()[-1]["reply_markup"] == botmod.back_menu_keyboard())

        flow_board = botmod.handle_callback(flow_board, fake_query("q3", "check"))
        check("callback check: edits venue picker",
              edits()[-1]["text"] == "Pick a place to check:"
              and len([b for r in edits()[-1]["reply_markup"]["inline_keyboard"][:-1]
                       for b in r]) == 6)

        flow_board = botmod.handle_callback(flow_board, fake_query("q4", "board"))
        check("callback board: edits board summary",
              "6 places" in edits()[-1]["text"])

        flow_board = botmod.handle_callback(flow_board, fake_query("q5", "help"))
        check("callback help: edits help text",
              edits()[-1]["text"] == botmod.HELP_TEXT)

        flow_board = botmod.handle_callback(flow_board, fake_query("q6", "docs"))
        check("callback docs: docs URL text with menu button",
              edits()[-1]["text"] == botmod.DOCS_TEXT
              and "https://pena-beta.vercel.app/docs/" in edits()[-1]["text"]
              and edits()[-1]["reply_markup"] == botmod.back_menu_keyboard())

        # Non-counted taps above must not eat quota: a check right after
        # them is still allowed.
        n_edits = len(edits())
        flow_board = botmod.handle_callback(flow_board, fake_query("q7", "check:drift"))
        check("callback check:drift allowed after free taps",
              len(edits()) == n_edits + 1
              and "Drift" in edits()[-1]["text"]
              and edits()[-1]["reply_markup"] == botmod.back_menu_keyboard())

        # Second check within the 60 s cooldown: refusal as an alert,
        # no edit, no quota spent.
        n_edits = len(edits())
        flow_board = botmod.handle_callback(flow_board, fake_query("q8", "check:phoenix"))
        check("callback check during cooldown: alert refusal, no edit",
              len(edits()) == n_edits
              and answers()[-1].get("show_alert") is True
              and "wait" in answers()[-1].get("text", "").lower())

        # Another chat is unaffected: its farm tap goes through.
        flow_board = botmod.handle_callback(
            flow_board, fake_query("q9", "farm:drift", chat_id=456))
        check("callback farm:drift on another chat allowed",
              "Farm plan: Drift" in edits()[-1]["text"])

        # Refresh reloads the board (real board: 17 rows) and shows the menu.
        flow_board = botmod.handle_callback(flow_board, fake_query("q10", "refresh"))
        check("callback refresh: board reloaded to 17 rows",
              len(flow_board["rows"]) == 17, f"got {len(flow_board['rows'])}")
        check("callback refresh: edits back to main menu",
              edits()[-1]["text"] == botmod.START_TEXT
              and edits()[-1]["reply_markup"] == botmod.main_menu_keyboard())

        # handle_update routes callback_query updates too.
        n_calls = len(calls)
        flow_board = botmod.handle_update(
            flow_board, {"update_id": 99, "callback_query": fake_query("q11", "menu")})
        check("handle_update routes callback_query",
              len(calls) > n_calls
              and answers()[-1]["callback_query_id"] == "q11")

    print()
    if failures:
        print(f"FAILED: {len(failures)} check(s): {', '.join(failures)}")
        return 1
    print("All checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
