#!/usr/bin/env python3
"""Set the Pena bot's description and about (short description) via Telegram Bot API.
Uses the custom.telegram-bot-pena connector's surrogate mechanism (same as telegram.py).
"""
import json
import sys
import urllib.request

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import dynamic_credential_entry, read_json_response

CONNECTOR = "custom.telegram-bot-pena"
BASE_TEMPLATE = "https://api.telegram.org/bot{}/{}"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")


def _call(method, payload=None):
    entry = dynamic_credential_entry(CONNECTOR)
    surrogate = str(entry["surrogate"]).strip()
    url = BASE_TEMPLATE.format(surrogate, method)
    data = None
    headers = {"Accept": "application/json"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(url, data=data, headers=headers, method="POST")
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=30) as resp:
        return read_json_response(resp)


SHORT = "Pena — Solana Perps Radar. Find the farm, skip the noise."
LONG = (
    "Pena ranks 17 Solana perps venues and tells you which ones are worth farming. "
    "FARM, MARGINAL, or SKIP — with the numbers to back it up. "
    "/top for today's pick, /check <name> for one venue, /farm <name> for the full 10-step plan. "
    "Web: pena-beta.vercel.app"
)

print("short len:", len(SHORT), "long len:", len(LONG))
r1 = _call("setMyShortDescription", {"short_description": SHORT})
print("setMyShortDescription:", json.dumps(r1, ensure_ascii=False))
r2 = _call("setMyDescription", {"description": LONG})
print("setMyDescription:", json.dumps(r2, ensure_ascii=False))
