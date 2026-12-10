"""Daily runner: fetch data, evaluate the regime, notify on a BUY/SELL flip.

    python -m algobot.run                       # normal run (used by the scheduled workflow)
    python -m algobot.run --dry-run             # print what would happen, change nothing
    python -m algobot.run --test-notification   # send a test push and exit
    python -m algobot.run --set-position USD    # tell the bot what you actually hold

Safe to run many times a day: a signal is sent once, when the stance flips.
"""

import argparse
import json
import os
import sys
import time

from . import config, data, news, notify, strategy

STATE_VERSION = 1


def day(t):
    return time.strftime("%Y-%m-%d", time.gmtime(t))


def nice_day(t):
    return time.strftime("%b %-d", time.gmtime(t))


def px(p):
    return f"${p:.4f}" if p < 10 else f"${p:,.0f}"


def load_json(path):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def save_json(path, obj, compact=False):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        json.dump(obj, f, separators=(",", ":")) if compact else json.dump(obj, f, indent=1)
        f.write("\n")
    os.replace(tmp, path)


def gather(now):
    """Fetches everything and evaluates the strategy on completed days."""
    btc, btc_live, btc_src = data.fetch_daily("BTC", config.LIVE_DAYS, config.MIN_BARS, now)
    algo, algo_live, algo_src = data.fetch_daily(config.ASSET, config.LIVE_DAYS, 30, now)
    alts, missing = {}, []
    for s in config.ALTS["symbols"]:
        try:
            candles, _, _ = data.fetch_daily(s, config.LIVE_DAYS, config.MIN_BARS, now)
            alts[s] = {c[0]: c[4] for c in candles}
        except RuntimeError as e:
            missing.append(s)
            print(f"warning: {e}", file=sys.stderr)
    if len(alts) < config.ALTS["min_symbols"]:
        raise RuntimeError(f"only {len(alts)} of {len(config.ALTS['symbols'])} index coins available")
    ev = strategy.evaluate(btc, alts, config.BTC, config.ALTS)
    return {
        "ev": ev,
        "btc": btc,
        "algo": algo,
        "price": (algo_live or algo[-1])[4],
        "btc_price": (btc_live or btc[-1])[4],
        "sources": {"BTC": btc_src, config.ASSET: algo_src},
        "missing": missing,
    }


def last_flip(ev):
    """Index of the day on which the current stance began."""
    pos = ev["position"]
    i = len(pos) - 1
    while i > 0 and pos[i - 1] == pos[i]:
        i -= 1
    return i


def describe(ev):
    nb = len(config.BTC["ema"]) * 2
    na = len(config.ALTS["ema"])
    b = round(ev["btc_score"][-1] * nb)
    a = round(ev["alt_score"][-1] * na)
    return (
        f"Bitcoin trend: {'UP' if ev['btc_state'][-1] else 'DOWN'} ({b}/{nb} votes). "
        f"Altcoin market: {'UP' if ev['alt_state'][-1] else 'DOWN'} ({a}/{na} votes)."
    )


def context_lines(fng, heads):
    lines = []
    if fng:
        lines.append(f"Fear & Greed: {fng['value']} ({fng['label']})")
    for h in (heads.get("algorand", []) + [x for x in heads.get("market", []) if x["risk"]])[:3]:
        lines.append(f"- {h['title'][:110]} ({h['source']})")
    return lines


def init_state(g, now):
    """First run: adopt the model's current stance and say so once."""
    ev = g["ev"]
    i = last_flip(ev)
    closes = {c[0]: c[4] for c in g["algo"]}
    since_t = ev["times"][i]
    since_px = closes.get(since_t, g["price"])
    position = "ALGO" if ev["position"][-1] else "USD"
    state = {
        "version": STATE_VERSION,
        "started": day(now),
        "position": position,
        "since": day(since_t),
        "since_price": since_px,
        "coins": 1.0,
        "signals": [{
            "date": day(since_t), "action": "BUY" if position == "ALGO" else "SELL", "price": since_px,
            "note": "model signal from before the bot was switched on",
        }],
        "outbox": [],
    }
    if position == "USD":
        body = (
            f"The model has been in USD since {nice_day(since_t)} (sell signal near {px(since_px)}; ALGO is {px(g['price'])} now). "
            "If you still hold ALGO: the model's stance is to be out, but selling this late into a downtrend has "
            "historically been close to a coin flip, so that call is yours. The next alert will be a BUY."
        )
    else:
        body = (
            f"The model has been holding ALGO since {nice_day(since_t)} (buy signal near {px(since_px)}; ALGO is {px(g['price'])} now). "
            "Nothing to do. The next alert will be a SELL."
        )
    state["outbox"].append({
        "title": f"ALGO signal bot is live - stance: hold {position}",
        "message": body + "\n" + describe(ev),
        "kind": "info",
    })
    return state


def apply_signal(state, g, fng, heads, now):
    """Flips the stance if the model disagrees with it. Returns True on a flip."""
    ev = g["ev"]
    want = "ALGO" if ev["position"][-1] else "USD"
    if want == state["position"]:
        return False
    price = g["price"]
    cost = config.COST_PER_TRADE
    signal = {"date": day(now), "close_date": day(ev["times"][-1]), "price": price,
              "btc_score": round(ev["btc_score"][-1], 3), "alt_score": round(ev["alt_score"][-1], 3)}
    if want == "USD":
        signal["action"] = "SELL"
        title = f"SELL ALGO -> USD at about {px(price)}"
        body = (
            f"The market turned bearish at the {nice_day(ev['times'][-1])} daily close. {describe(ev)}\n"
            "Move your ALGO into USD/USDC and wait. The aim is to buy back more ALGO lower; I will tell you when."
        )
    else:
        signal["action"] = "BUY"
        title = f"BUY ALGO at about {px(price)}"
        ratio = state["since_price"] / price * (1 - cost) ** 2
        state["coins"] = round(state.get("coins", 1.0) * ratio, 6)
        signal["trip_multiple"] = round(ratio, 4)
        if ratio >= 1:
            outcome = f"You sold near {px(state['since_price'])} on {state['since']}; buying back now gives about {ratio - 1:.0%} more ALGO after fees."
        else:
            outcome = (f"You sold near {px(state['since_price'])} on {state['since']}; buying back now gives about {1 - ratio:.0%} fewer ALGO. "
                       "That is the cost of a false alarm; the rule accepts small losses like this to avoid the big drops.")
        body = (
            f"The market turned bullish at the {nice_day(ev['times'][-1])} daily close. {describe(ev)}\n"
            f"Convert your USD/USDC back into ALGO. {outcome}"
        )
    extra = context_lines(fng, heads)
    state["position"] = want
    state["since"] = day(now)
    state["since_price"] = price
    state["signals"] = (state.get("signals", []) + [signal])[-200:]
    state["outbox"].append({"title": title, "message": body + ("\n\n" + "\n".join(extra) if extra else ""),
                            "kind": signal["action"].lower()})
    return True


def flush_outbox(state):
    """Delivers queued notifications; anything undelivered stays for the next run."""
    if not notify.channels():
        if state["outbox"]:
            print("warning: no notification channel configured (set the NTFY_TOPIC secret); "
                  f"{len(state['outbox'])} message(s) waiting", file=sys.stderr)
        return
    left = []
    for m in state["outbox"]:
        if notify.send(m["title"], m["message"], m.get("kind", "info"), click=config.DASHBOARD_URL):
            print(f"notified: {m['title']}")
        else:
            left.append(m)
    state["outbox"] = left[-20:]


def build_dashboard(state, g, fng, heads, now):
    ev = g["ev"]
    n = min(len(ev["times"]), 730)
    closes = {c[0]: c[4] for c in g["algo"]}
    times = ev["times"][-n:]
    nb = len(config.BTC["ema"]) * 2
    na = len(config.ALTS["ema"])
    return {
        "updated": int(now),
        "asset": config.ASSET,
        "position": state["position"],
        "since": state["since"],
        "since_price": state["since_price"],
        "price": g["price"],
        "btc_price": g["btc_price"],
        "model_position": "ALGO" if ev["position"][-1] else "USD",
        "coins": state.get("coins", 1.0),
        "started": state.get("started"),
        "btc": {"state": ev["btc_state"][-1], "votes": round(ev["btc_score"][-1] * nb), "of": nb},
        "alts": {"state": ev["alt_state"][-1], "votes": round(ev["alt_score"][-1] * na), "of": na,
                 "coins": len(config.ALTS["symbols"]) - len(g["missing"])},
        "fear_greed": fng,
        "news": heads,
        "signals": state.get("signals", [])[-30:],
        "pending_notifications": len(state.get("outbox", [])),
        "sources": g["sources"],
        "series": {
            "t": times,
            "close": [closes.get(t) for t in times],
            "position": ev["position"][-n:],
        },
    }


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--state", default="algo/data/state.json")
    ap.add_argument("--dashboard", default="algo/data/dashboard.json")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--test-notification", action="store_true")
    ap.add_argument("--set-position", choices=["ALGO", "USD"])
    args = ap.parse_args(argv)
    now = time.time()

    if args.test_notification:
        if not notify.channels():
            print("No notification channel configured. Set the NTFY_TOPIC secret.", file=sys.stderr)
            return 1
        ok = notify.send("ALGO signal bot: test", "Notifications work. You will only hear from me on a BUY or SELL.",
                         click=config.DASHBOARD_URL)
        print("test notification sent" if ok else "test notification FAILED")
        return 0 if ok else 1

    g = gather(now)
    fng = data.fear_greed()
    heads = news.headlines()
    state = load_json(args.state)

    if state is None:
        state = init_state(g, now)
        print(f"initialised: holding {state['position']} since {state['since']}")
    if args.set_position and args.set_position != state["position"]:
        state["position"] = args.set_position
        state["since"] = day(now)
        state["since_price"] = g["price"]
        state["signals"] = state.get("signals", []) + [{
            "date": day(now), "action": "BUY" if args.set_position == "ALGO" else "SELL", "price": g["price"],
            "note": "position set by hand",
        }]
        print(f"position set by hand to {args.set_position}")

    flipped = apply_signal(state, g, fng, heads, now)
    ev = g["ev"]
    print(f"{day(ev['times'][-1])} close | ALGO {px(g['price'])} | {describe(ev)} | stance: hold {state['position']}"
          + (" | NEW SIGNAL" if flipped else ""))

    if args.dry_run:
        for m in state["outbox"]:
            print(f"\n[would notify] {m['title']}\n{m['message']}")
        return 0

    waiting = len(state["outbox"])
    flush_outbox(state)
    old = load_json(args.dashboard)
    same_day = bool(old) and old.get("series", {}).get("t", [None])[-1] == ev["times"][-1]
    if same_day and not flipped and not args.set_position and len(state["outbox"]) == waiting:
        print("nothing new since the last run; files left untouched")
        return 0
    save_json(args.state, state)
    save_json(args.dashboard, build_dashboard(state, g, fng, heads, now), compact=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
