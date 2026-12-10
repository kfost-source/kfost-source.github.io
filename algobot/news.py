"""Headline context: what is going on around Algorand and the wider market.

Headlines never trigger a trade on their own (that cannot be backtested and
would cause false alarms). They are attached to BUY/SELL notifications and
shown on the dashboard so you can see the backdrop for a signal.
"""

import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

FEEDS = [
    ("Google News", "https://news.google.com/rss/search?q=Algorand+when:7d&hl=en-US&gl=US&ceid=US:en", "algo"),
    ("CoinDesk", "https://www.coindesk.com/arc/outboundfeeds/rss/", "market"),
    ("Cointelegraph", "https://cointelegraph.com/rss", "market"),
    ("Decrypt", "https://decrypt.co/feed", "market"),
]

ALGO_RE = re.compile(r"\balgorand\b|\bALGO\b")
RISK_RE = re.compile(
    r"\b(hack(ed|s)?|exploit(ed|s)?|breach|delist(s|ed|ing)?|halt(s|ed)?|outage|lawsuit|sue[sd]?|SEC|ban(s|ned)?|"
    r"insolven\w*|bankrupt\w*|liquidat\w*|crash(es|ed)?|plunge[sd]?|sell-?off|collapse[sd]?|depeg\w*|fraud|"
    r"sanction\w*|rate (hike|cut)s?|recession|tariff\w*|war)\b",
    re.I,
)
NOISE_RE = re.compile(r"price (prediction|forecast)|forecast for 20\d\d|\bsponsored\b", re.I)


def _text(el, tag):
    x = el.find(tag)
    return (x.text or "").strip() if x is not None else ""


def _fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; algo-signal-bot/1.0)"})
    with urllib.request.urlopen(req, timeout=15) as r:
        return r.read(3_000_000)


def headlines(max_age_days=4, limit=6):
    """Returns {"algorand": [...], "market": [...]}; each item has
    title, url, source, ts, risk. Best effort: a feed that fails is skipped."""
    now = time.time()
    out = {"algorand": [], "market": []}
    seen = set()
    for source, url, kind in FEEDS:
        try:
            root = ET.fromstring(_fetch(url))
        except Exception as e:  # noqa: BLE001
            print(f"news feed {source} unavailable: {e}", file=sys.stderr)
            continue
        for item in root.iter("item"):
            title = re.sub(r"\s+", " ", _text(item, "title"))[:200]
            link = _text(item, "link")
            if not title or not link.startswith("https://") or NOISE_RE.search(title):
                continue
            try:
                ts = parsedate_to_datetime(_text(item, "pubDate")).timestamp()
            except Exception:  # noqa: BLE001
                continue
            if now - ts > max_age_days * 86400 or ts > now + 3600:
                continue
            key = re.sub(r"\W+", "", title.lower())[:60]
            if key in seen:
                continue
            is_algo = bool(ALGO_RE.search(title))
            risk = bool(RISK_RE.search(title))
            if kind == "algo" and not is_algo:
                continue
            if kind == "market" and not (is_algo or risk):
                continue
            seen.add(key)
            entry = {"title": title, "url": link[:500], "source": source, "ts": int(ts), "risk": risk}
            out["algorand" if is_algo else "market"].append(entry)
    for k in out:
        out[k] = sorted(out[k], key=lambda e: -e["ts"])[:limit]
    return out
