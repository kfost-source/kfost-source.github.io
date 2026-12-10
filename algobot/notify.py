"""Phone notifications. Configure at least one channel through environment
variables (GitHub Actions secrets):

  NTFY_TOPIC                         -> push via the free ntfy app (ntfy.sh)
  TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID -> Telegram message
"""

import json
import os
import sys
import urllib.request


def _post_json(url, payload):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "User-Agent": "algo-signal-bot/1.0"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as r:
        r.read(100_000)


def channels():
    out = []
    if os.environ.get("NTFY_TOPIC", "").strip():
        out.append("ntfy")
    if os.environ.get("TELEGRAM_BOT_TOKEN", "").strip() and os.environ.get("TELEGRAM_CHAT_ID", "").strip():
        out.append("telegram")
    return out


def send(title, message, kind="info", click=None):
    """Sends to every configured channel. Returns True if at least one
    delivery succeeded (so the caller can retry later otherwise)."""
    ok = False
    tags = {"buy": ["green_circle", "chart_with_upwards_trend"], "sell": ["red_circle", "chart_with_downwards_trend"]}.get(
        kind, ["information_source"]
    )
    if "ntfy" in channels():
        try:
            payload = {
                "topic": os.environ["NTFY_TOPIC"].strip(),
                "title": title,
                "message": message,
                "priority": 5 if kind in ("buy", "sell") else 3,
                "tags": tags,
            }
            if click:
                payload["click"] = click
            _post_json(os.environ.get("NTFY_SERVER", "https://ntfy.sh").strip().rstrip("/"), payload)
            ok = True
        except Exception as e:  # noqa: BLE001
            print(f"ntfy delivery failed: {type(e).__name__}", file=sys.stderr)
    if "telegram" in channels():
        try:
            text = f"{title}\n\n{message}" + (f"\n\n{click}" if click else "")
            _post_json(
                f"https://api.telegram.org/bot{os.environ['TELEGRAM_BOT_TOKEN'].strip()}/sendMessage",
                {"chat_id": os.environ["TELEGRAM_CHAT_ID"].strip(), "text": text, "disable_web_page_preview": True},
            )
            ok = True
        except Exception as e:  # noqa: BLE001
            print(f"telegram delivery failed: {type(e).__name__}", file=sys.stderr)
    return ok
