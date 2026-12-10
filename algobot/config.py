"""Strategy and runtime settings.

The strategy numbers below sit in the middle of a wide plateau found in
backtests on ALGO and 37 other altcoins (see README). They are deliberately
not fine-tuned: nearby values give similar results, which is the point.
"""

ASSET = "ALGO"

# Regime 1: Bitcoin trend. Eight trend-followers vote; each one is "price vs
# its EMA" with a dead band so that noise around the average is ignored.
# Half use a fixed 4% band, half use a band of 1.5x BTC's average true range,
# which widens and narrows as volatility changes.
BTC = {
    "ema": [60, 80, 100, 120],
    "band": 0.04,
    "atr_k": 1.5,
    "atr_n": 20,
    "exit_at": 0.375,   # bearish once this share of voters (or fewer) is bullish
    "enter_at": 0.625,  # bullish again once this share (or more) is bullish
}

# Regime 2: breadth of the altcoin market, measured by an equal-weight index
# of ten long-lived large altcoins. Three voters, majority rules.
ALTS = {
    "symbols": ["ETH", "XRP", "ADA", "LTC", "LINK", "XLM", "DOGE", "BCH", "ETC", "ATOM"],
    "min_symbols": 6,
    "ema": [60, 80, 100],
    "band": 0.06,
    "exit_at": 0.34,
    "enter_at": 0.66,
}

# Assumed cost per trade (exchange fee + slippage), used for the model's
# running ALGO count and in backtests.
COST_PER_TRADE = 0.005

# Days of history fetched on each live run. The slowest average (120 days)
# has fully converged long before the end of this window.
LIVE_DAYS = 1000
MIN_BARS = 450

DASHBOARD_URL = "https://kfost.com/algo/"
