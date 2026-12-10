"""Backtest of the exact live strategy.

    python -m algobot.backtest                 # ALGO, writes algo/data/backtest.json
    python -m algobot.backtest --basket        # same rules on other altcoins (robustness check)

Accounting is in ALGO: you start with 1 ALGO and the result is how many ALGO
you end with. A signal decided at a daily close is executed at the next
day's open, paying COST_PER_TRADE each way.
"""

import argparse
import calendar
import json
import math
import sys
import time

from . import config, data, strategy

BASKET = (
    "ADA XLM XRP DOT ATOM NEAR HBAR XTZ LINK LTC ETH SOL AVAX VET IOTA ZIL ONE EGLD THETA NEO TRX DOGE BCH ETC "
    "FIL SAND MANA CHZ ENJ KAVA BAT ZEC DASH QTUM ONT"
).split()


def day(t):
    return time.strftime("%Y-%m-%d", time.gmtime(t))


def simulate(candles, position_by_time, cost, start_t=0):
    """candles: asset candles. position_by_time: {t: 0/1} decided at close of t.
    Returns (equity_in_coins per candle, trades, round_trips)."""
    coins, usd, cur = 1.0, 0.0, 1
    equity, trades, trips = [], [], []
    sell_px = None
    for i, c in enumerate(candles):
        t, o, close = c[0], c[1], c[4]
        if i and t >= start_t:
            want = position_by_time.get(candles[i - 1][0], cur)
            if want != cur:
                if want == 0:
                    usd, coins = coins * o * (1 - cost), 0.0
                    sell_px = o
                    trades.append({"t": t, "action": "SELL", "price": o})
                else:
                    coins, usd = usd / o * (1 - cost), 0.0
                    trades.append({"t": t, "action": "BUY", "price": o})
                    trips.append({"sell_t": trades[-2]["t"], "sell": sell_px, "buy_t": t, "buy": o,
                                  "multiple": sell_px / o * (1 - cost) ** 2})
                cur = want
        equity.append(coins + usd / close)
    return equity, trades, trips


def load_regime(log=print):
    """Downloads full history for BTC and the alt index and evaluates the regime."""
    log("downloading BTC history")
    btc = data.fetch_full_history("BTC")
    alts = {}
    for s in config.ALTS["symbols"]:
        log(f"downloading {s}")
        alts[s] = {c[0]: c[4] for c in data.fetch_full_history(s)}
    ev = strategy.evaluate(btc, alts, config.BTC, config.ALTS)
    return ev


def summarize(candles, equity, trades, trips):
    years = {}
    for c, e in zip(candles, equity):
        y = time.gmtime(c[0]).tm_year
        years.setdefault(y, [e, e])[1] = e
    by_year, prev = {}, 1.0
    for y in sorted(years):
        by_year[str(y)] = round(years[y][1] / prev, 3)
        prev = years[y][1]
    realized, peak, worst_dd = 1.0, 1.0, 0.0
    for tr in trips:
        realized *= tr["multiple"]
        peak = max(peak, realized)
        worst_dd = min(worst_dd, realized / peak - 1)
    n_years = (candles[-1][0] - candles[0][0]) / 86400 / 365.25
    wins = [t for t in trips if t["multiple"] > 1]
    return {
        "from": day(candles[0][0]),
        "to": day(candles[-1][0]),
        "years": round(n_years, 2),
        "final_multiple": round(equity[-1], 3),
        "annualized_multiple": round(equity[-1] ** (1 / n_years), 3),
        "trades": len(trades),
        "round_trips": len(trips),
        "round_trips_per_year": round(len(trips) / n_years, 2),
        "win_rate": round(len(wins) / len(trips), 3) if trips else None,
        "best_trip": round(max(t["multiple"] for t in trips), 3) if trips else None,
        "worst_trip": round(min(t["multiple"] for t in trips), 3) if trips else None,
        "worst_realized_drawdown": round(worst_dd, 3),
        "by_year": by_year,
        "cost_per_trade": config.COST_PER_TRADE,
    }


def backtest_symbol(symbol, ev, start=None, cost=config.COST_PER_TRADE):
    candles = data.fetch_full_history(symbol)
    if start:
        t0 = calendar.timegm(time.strptime(start, "%Y-%m-%d"))
        candles = [c for c in candles if c[0] >= t0]
    pos = dict(zip(ev["times"], ev["position"]))
    equity, trades, trips = simulate(candles, pos, cost)
    return candles, equity, trades, trips


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="algo/data/backtest.json")
    ap.add_argument("--start", default="2020-01-01", help="first day of the ALGO backtest (skips the post-listing collapse)")
    ap.add_argument("--basket", action="store_true", help="run the same rules on other altcoins instead")
    args = ap.parse_args(argv)
    ev = load_regime(lambda m: print(m, file=sys.stderr))

    if args.basket:
        logs = []
        for s in [config.ASSET] + BASKET:
            try:
                candles, equity, trades, trips = backtest_symbol(s, ev)
            except Exception as e:  # noqa: BLE001
                print(f"{s:6s} skipped: {e}")
                continue
            if len(candles) < 700:
                continue
            sm = summarize(candles, equity, trades, trips)
            logs.append(math.log(sm["annualized_multiple"]))
            print(f"{s:6s} {sm['from']}..{sm['to']}  x{sm['final_multiple']:8.2f}  per year x{sm['annualized_multiple']:.2f}"
                  f"  round trips {sm['round_trips']:2d}  worst trip x{sm['worst_trip']}")
        print(f"\ncoins: {len(logs)}   ended with more coins than holding: {sum(1 for x in logs if x > 0)}"
              f"   average per-year multiple x{math.exp(sum(logs) / len(logs)):.2f}")
        return 0

    candles, equity, trades, trips = backtest_symbol(config.ASSET, ev, start=args.start)
    summary = summarize(candles, equity, trades, trips)
    pos = dict(zip(ev["times"], ev["position"]))
    out = {
        "generated": int(time.time()),
        "asset": config.ASSET,
        "summary": summary,
        "round_trips": [
            {"sell_date": day(t["sell_t"]), "sell": t["sell"], "buy_date": day(t["buy_t"]), "buy": t["buy"],
             "multiple": round(t["multiple"], 3)} for t in trips
        ],
        "open_trade": ({"sell_date": day(trades[-1]["t"]), "sell": trades[-1]["price"]}
                       if trades and trades[-1]["action"] == "SELL" else None),
        "series": {
            "t": [c[0] for c in candles],
            "close": [c[4] for c in candles],
            "position": [pos.get(c[0], 1) for c in candles],
            "coins": [round(e, 4) for e in equity],
        },
    }
    with open(args.out, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
