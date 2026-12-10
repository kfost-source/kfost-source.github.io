"""The signal logic, shared by the live bot and the backtester.

Pure functions over plain lists so the exact same code decides live signals
and produces the backtest numbers.

Rule: hold ALGO only while BOTH the Bitcoin trend regime and the altcoin
breadth regime are bullish. Otherwise sit in USD and wait.
"""

import math


def ema(xs, n):
    a = 2.0 / (n + 1)
    out = []
    prev = None
    for x in xs:
        prev = x if prev is None else prev + a * (x - prev)
        out.append(prev)
    return out


def atr(high, low, close, n):
    """Wilder's average true range."""
    out = []
    prev = None
    for i in range(len(close)):
        tr = high[i] - low[i]
        if i:
            tr = max(tr, abs(high[i] - close[i - 1]), abs(low[i] - close[i - 1]))
        prev = tr if prev is None else prev + (tr - prev) / n
        out.append(prev)
    return out


def band_votes(close, avg, width):
    """1 while price is above avg+width, 0 once below avg-width, else unchanged."""
    out = []
    state = 1
    for c, m, w in zip(close, avg, width):
        if state == 0 and c > m + w:
            state = 1
        elif state == 1 and c < m - w:
            state = 0
        out.append(state)
    return out


def hysteresis(score, exit_at, enter_at):
    out = []
    state = 1
    for s in score:
        if state == 1 and s <= exit_at + 1e-9:
            state = 0
        elif state == 0 and s >= enter_at - 1e-9:
            state = 1
        out.append(state)
    return out


def _mean_rows(rows):
    return [sum(col) / len(col) for col in zip(*rows)]


def btc_regime(high, low, close, p):
    """Returns (share of bullish voters, regime 0/1) per day."""
    a = atr(high, low, close, p["atr_n"])
    voters = []
    for n in p["ema"]:
        m = ema(close, n)
        voters.append(band_votes(close, m, [x * p["band"] for x in m]))
        voters.append(band_votes(close, m, [x * p["atr_k"] for x in a]))
    score = _mean_rows(voters)
    return score, hysteresis(score, p["exit_at"], p["enter_at"])


def alt_index(times, closes_by_symbol):
    """Equal-weight index: each day moves by the mean log return of the coins
    that have a close on that day and the day before."""
    out = []
    level = 0.0
    for i, t in enumerate(times):
        if i:
            rets = []
            for series in closes_by_symbol.values():
                a = series.get(times[i - 1])
                b = series.get(t)
                if a and b and a > 0 and b > 0:
                    rets.append(math.log(b / a))
            if rets:
                level += sum(rets) / len(rets)
        out.append(math.exp(level))
    return out


def alt_regime(index, p):
    voters = []
    for n in p["ema"]:
        m = ema(index, n)
        voters.append(band_votes(index, m, [x * p["band"] for x in m]))
    score = _mean_rows(voters)
    return score, hysteresis(score, p["exit_at"], p["enter_at"])


def evaluate(btc, alt_closes, btc_params, alt_params):
    """btc: list of candles [t, o, h, l, c, v] (completed days, ascending).
    alt_closes: {symbol: {t: close}}.

    Returns per-day lists keyed by name; `position` is 1 (hold ALGO) or
    0 (hold USD), decided at that day's close.
    """
    times = [c[0] for c in btc]
    b_score, b_state = btc_regime([c[2] for c in btc], [c[3] for c in btc], [c[4] for c in btc], btc_params)
    index = alt_index(times, alt_closes)
    a_score, a_state = alt_regime(index, alt_params)
    return {
        "times": times,
        "btc_score": b_score,
        "btc_state": b_state,
        "alt_index": index,
        "alt_score": a_score,
        "alt_state": a_state,
        "position": [x & y for x, y in zip(b_state, a_state)],
    }
