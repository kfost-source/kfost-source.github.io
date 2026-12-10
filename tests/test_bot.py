import os
import tempfile
import unittest
from unittest import mock

from algobot import backtest, config, notify, run, strategy

DAY = 86400


def candles(closes, t0=1_600_000_000 // DAY * DAY):
    return [[t0 + i * DAY, c, c * 1.01, c * 0.99, c, 1.0] for i, c in enumerate(closes)]


def market(shape):
    """BTC candles plus ten alts that follow the same path."""
    btc = candles(shape)
    alts = {s: {c[0]: c[4] * (i + 1) for c in btc} for i, s in enumerate(config.ALTS["symbols"])}
    return btc, alts


RISE = [100 * 1.004 ** i for i in range(300)]
FALL = [RISE[-1] * 0.99 ** i for i in range(1, 120)]
RECOVER = [FALL[-1] * 1.012 ** i for i in range(1, 150)]


class StrategyTest(unittest.TestCase):
    def test_ema_tracks_constant(self):
        self.assertEqual(strategy.ema([5.0] * 10, 20)[-1], 5.0)

    def test_band_votes_ignore_noise_inside_band(self):
        close = [100, 103, 97, 102, 98]
        self.assertEqual(strategy.band_votes(close, [100] * 5, [4] * 5), [1] * 5)
        self.assertEqual(strategy.band_votes([100, 95, 103, 105], [100] * 4, [4] * 4), [1, 0, 0, 1])

    def test_hysteresis(self):
        self.assertEqual(strategy.hysteresis([1, 0.5, 0.375, 0.5, 0.625, 0.5], 0.375, 0.625), [1, 1, 0, 0, 1, 1])

    def test_uptrend_holds_then_downtrend_exits_then_reenters(self):
        btc, alts = market(RISE + FALL + RECOVER)
        pos = strategy.evaluate(btc, alts, config.BTC, config.ALTS)["position"]
        self.assertTrue(all(pos[:300]), "should hold ALGO through a steady uptrend")
        self.assertEqual(pos[300 + len(FALL) - 1], 0, "should be in USD deep into a downtrend")
        self.assertEqual(pos[-1], 1, "should be back in ALGO after a sustained recovery")
        flips = sum(1 for a, b in zip(pos, pos[1:]) if a != b)
        self.assertEqual(flips, 2)

    def test_needs_both_regimes(self):
        btc, alts = market(RISE)
        weak = {s: {t: v * 0.985 ** i for i, (t, v) in enumerate(sorted(series.items()))} for s, series in alts.items()}
        ev = strategy.evaluate(btc, weak, config.BTC, config.ALTS)
        self.assertEqual((ev["btc_state"][-1], ev["alt_state"][-1], ev["position"][-1]), (1, 0, 0))

    def test_alt_index_skips_missing_coins(self):
        idx = strategy.alt_index([1, 2, 3], {"A": {1: 10, 2: 11, 3: 12.1}, "B": {1: 5, 3: 6}})
        self.assertAlmostEqual(idx[1], 1.1)
        self.assertAlmostEqual(idx[2], 1.21)


class BacktestTest(unittest.TestCase):
    def test_round_trip_accounting(self):
        cs = candles([1.0, 1.0, 0.5, 0.5, 0.5])
        t = [c[0] for c in cs]
        equity, trades, trips = backtest.simulate(cs, {t[0]: 0, t[1]: 0, t[2]: 1, t[3]: 1}, cost=0.01)
        self.assertEqual([x["action"] for x in trades], ["SELL", "BUY"])
        self.assertAlmostEqual(trips[0]["multiple"], 2 * 0.99 * 0.99)
        self.assertAlmostEqual(equity[-1], 2 * 0.99 * 0.99)

    def test_holding_changes_nothing(self):
        cs = candles([1.0, 2.0, 0.5])
        equity, trades, _ = backtest.simulate(cs, {}, cost=0.01)
        self.assertEqual((equity, trades), ([1.0, 1.0, 1.0], []))


class RunnerTest(unittest.TestCase):
    def gathered(self, shape, price):
        btc, alts = market(shape)
        ev = strategy.evaluate(btc, alts, config.BTC, config.ALTS)
        return {"ev": ev, "btc": btc, "algo": candles([price] * len(btc)), "price": price, "btc_price": btc[-1][4],
                "sources": {}, "missing": []}

    def test_sell_then_buy_updates_coin_count_once(self):
        now = 1_700_000_000
        state = run.init_state(self.gathered(RISE, 0.20), now)
        self.assertEqual(state["position"], "ALGO")
        state["outbox"].clear()

        g = self.gathered(RISE + FALL, 0.20)
        self.assertTrue(run.apply_signal(state, g, None, {}, now))
        self.assertEqual((state["position"], state["outbox"][-1]["kind"]), ("USD", "sell"))
        self.assertFalse(run.apply_signal(state, g, None, {}, now), "same data must not signal twice")

        g = self.gathered(RISE + FALL + RECOVER, 0.10)
        self.assertTrue(run.apply_signal(state, g, None, {}, now))
        self.assertEqual(state["position"], "ALGO")
        self.assertAlmostEqual(state["coins"], 2 * (1 - config.COST_PER_TRADE) ** 2, places=5)
        self.assertIn("more ALGO", state["outbox"][-1]["message"])

    def test_undelivered_notifications_are_kept(self):
        state = {"outbox": [{"title": "t", "message": "m", "kind": "sell"}]}
        with mock.patch.dict(os.environ, {"NTFY_TOPIC": "x"}), mock.patch.object(notify, "_post_json", side_effect=OSError):
            run.flush_outbox(state)
        self.assertEqual(len(state["outbox"]), 1)
        with mock.patch.dict(os.environ, {"NTFY_TOPIC": "x"}), mock.patch.object(notify, "_post_json") as post:
            run.flush_outbox(state)
        self.assertEqual(state["outbox"], [])
        self.assertEqual(post.call_args[0][1]["priority"], 5)

    def test_state_roundtrip(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "x", "state.json")
            run.save_json(path, {"a": 1})
            self.assertEqual(run.load_json(path), {"a": 1})
            self.assertIsNone(run.load_json(path + ".missing"))


if __name__ == "__main__":
    unittest.main()
