"""Market data from public, key-less exchange APIs, with fallbacks.

Every function returns daily candles as [t, open, high, low, close, volume]
with t = start of the UTC day in seconds, ascending.
"""

import json
import sys
import time
import urllib.error
import urllib.request

DAY = 86400
UA = {"User-Agent": "algo-signal-bot/1.0", "Accept": "application/json"}


def http_json(url, timeout=25, tries=3):
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read(8_000_000).decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, ValueError, OSError) as e:
            last = e
            time.sleep(1.5 * (i + 1))
    raise RuntimeError(f"GET {url.split('?')[0]} failed: {last}")


def _binance(symbol, days):
    out = {}
    end = None
    while len(out) < days:
        url = f"https://data-api.binance.vision/api/v3/klines?symbol={symbol}USDT&interval=1d&limit=1000"
        if end:
            url += f"&endTime={end}"
        rows = http_json(url)
        if not rows:
            break
        for r in rows:
            out[r[0] // 1000] = [r[0] // 1000, float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[5])]
        if len(rows) < 1000:
            break
        end = rows[0][0] - 1
    return [out[k] for k in sorted(out)][-days:]


def _coinbase(symbol, days):
    out = {}
    end = int(time.time()) // DAY * DAY + DAY
    start_limit = end - days * DAY
    while end > start_limit:
        start = max(end - 300 * DAY, start_limit)
        iso = lambda t: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))
        rows = http_json(
            f"https://api.exchange.coinbase.com/products/{symbol}-USD/candles?granularity=86400&start={iso(start)}&end={iso(end)}"
        )
        for r in rows:  # [time, low, high, open, close, volume]
            out[int(r[0])] = [int(r[0]), float(r[3]), float(r[2]), float(r[1]), float(r[4]), float(r[5])]
        end = start
        time.sleep(0.15)
    return [out[k] for k in sorted(out)][-days:]


def _kraken(symbol, days):
    pair = {"BTC": "XBT", "DOGE": "XDG"}.get(symbol, symbol) + "USD"
    d = http_json(f"https://api.kraken.com/0/public/OHLC?pair={pair}&interval=1440")
    if d.get("error"):
        raise RuntimeError(f"kraken: {d['error']}")
    rows = next(v for k, v in d["result"].items() if k != "last")
    return [[int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[6])] for r in rows][-days:]


SOURCES = [("binance", _binance), ("coinbase", _coinbase), ("kraken", _kraken)]


def _clean(rows, now):
    """Drop malformed rows; split off the still-forming candle for today."""
    done, live = [], None
    for r in rows:
        if not (r[4] > 0 and r[2] >= r[3] > 0):
            continue
        if r[0] + DAY <= now:
            done.append(r)
        elif r[0] <= now:
            live = r
    return done, live


def fetch_daily(symbol, days, min_bars, now=None):
    """Returns (completed_candles, live_candle_or_None, source_name).

    Tries each exchange in turn and accepts the first whose data is fresh
    (latest completed day is yesterday) and long enough.
    """
    now = now or time.time()
    errors = []
    for name, fn in SOURCES:
        try:
            done, live = _clean(fn(symbol, days + 1), now)
            if len(done) < min_bars:
                raise RuntimeError(f"only {len(done)} bars")
            if done[-1][0] + 2 * DAY < now - 3600:
                raise RuntimeError("stale data")
            gaps = sum(1 for a, b in zip(done, done[1:]) if b[0] - a[0] != DAY)
            if gaps > 5:
                raise RuntimeError(f"{gaps} gaps in history")
            return done, live, name
        except Exception as e:  # noqa: BLE001 - any failure means "try the next source"
            errors.append(f"{name}: {e}")
    raise RuntimeError(f"no data for {symbol}: " + "; ".join(errors))


def fetch_full_history(symbol):
    """Everything Binance has for the pair (used by the backtester)."""
    out = {}
    start = 1500000000000
    while True:
        rows = http_json(
            f"https://data-api.binance.vision/api/v3/klines?symbol={symbol}USDT&interval=1d&limit=1000&startTime={start}"
        )
        for r in rows:
            out[r[0] // 1000] = [r[0] // 1000, float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[5])]
        if len(rows) < 1000:
            break
        start = rows[-1][0] + 1
    done, _ = _clean([out[k] for k in sorted(out)], time.time())
    return done


def fear_greed():
    """Crypto Fear & Greed index (0-100). Context only; best effort."""
    try:
        d = http_json("https://api.alternative.me/fng/?limit=1", tries=2)["data"][0]
        return {"value": int(d["value"]), "label": str(d["value_classification"])[:40]}
    except Exception as e:  # noqa: BLE001
        print(f"fear&greed unavailable: {e}", file=sys.stderr)
        return None
