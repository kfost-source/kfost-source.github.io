# ALGO signal bot

Tells you when to **hold ALGO** and when to **sit in USD**, with the goal of
ending up with more ALGO. It never trades. It checks the market once a day and
sends a phone notification only when the stance flips: one BUY or one SELL,
about four alerts a year.

Dashboard: <https://kfost.com/algo/>

## Setup (about five minutes)

1. **Install ntfy on your phone** (free, App Store / Google Play) and subscribe
   to a topic with a long, hard-to-guess name, for example
   `algo-signal-` followed by 16 random characters. Anyone who knows the name
   can read or send messages on it, so treat it like a password.
2. **Add the topic as a repository secret.** On GitHub: Settings → Secrets and
   variables → Actions → New repository secret. Name `NTFY_TOPIC`, value = the
   topic name.
3. **Get the code onto the `main` branch.** Scheduled workflows only run from
   the default branch.
4. **Send a test.** Actions tab → "ALGO signal" → Run workflow → tick "Send a
   test notification". Your phone should buzz within a few seconds.

Telegram also works: set the secrets `TELEGRAM_BOT_TOKEN` and
`TELEGRAM_CHAT_ID` instead of, or as well as, `NTFY_TOPIC`.

On its first run the bot sends one message with its current stance. After
that it is silent until a BUY or SELL.

## What to do when it alerts

- **SELL**: convert your ALGO to USD or USDC and wait.
- **BUY**: convert it back to ALGO. The message says how much more (or less)
  ALGO the round trip gave you.

Signals are decided at the daily close (00:00 UTC, early evening in the US)
and the backtest loses almost nothing if you act up to a day late, so there
is no need to rush.

If you skip a signal, tell the bot what you actually hold: Actions → "ALGO
signal" → Run workflow → set "what I actually hold". If that differs from the
model's stance it will repeat the signal once.

## How it decides

Hold ALGO only while **both** of these are in a confirmed uptrend:

1. **Bitcoin's trend.** Eight trend-followers vote. Each compares BTC with its
   60, 80, 100 or 120-day average and ignores moves inside a dead band (a
   fixed 4% for four of them, 1.5x BTC's recent daily range for the other
   four, so the band adapts to volatility). Bearish at 3 or fewer bullish
   votes, bullish again at 5 or more.
2. **The altcoin market's trend.** Three votes on an equal-weight index of ten
   large altcoins (ETH, XRP, ADA, LTC, LINK, XLM, DOGE, BCH, ETC, ATOM) against
   its 60/80/100-day averages with a 6% band. Majority rules.

Otherwise it sits in USD.

Why not ALGO's own chart? I tested that. Signals from a single altcoin's own
price (moving averages, breakouts, momentum) whipsaw badly and gave back most
of their gains in rising markets. Altcoins fall hardest when the whole market
turns, and the market-wide trend is a much cleaner signal. Using many voters
instead of one tuned setting means no single parameter choice matters much.

Headlines and the Fear & Greed index are fetched for context and included in
alerts and on the dashboard. They do not trigger trades: sentiment rules did
not improve results in testing, and headline rules cannot be tested at all.

## Backtest

Same code as the live bot, ALGO count as the yardstick (start with 1 ALGO),
signal at the daily close, trade at the next open, 0.5% cost per trade.

ALGO, 1 Jan 2020 to 9 Dec 2026:

| | |
|---|---|
| ALGO count at the end | x31 (holding = x1) |
| Round trips | 14 (about 2 per year) |
| Round trips that gained ALGO | 9 of 14 |
| Best / worst round trip | +223% / -21% |
| By year | 2020 x1.29, 2021 x1.37, 2022 x6.96, 2023 x0.86, 2024 x1.36, 2025 x1.75, 2026 x1.22 |

Robustness checks:

- **Other coins, same rules, nothing re-tuned:** 34 of 35 other altcoins ended
  with more coins than holding (`python -m algobot.backtest --basket`).
- **Parameter changes:** averages 25% shorter to 50% longer, bands from 2% to
  8%, twelve random choices of index coins: all landed in the same range.
- **Walk-forward:** choosing parameters using only data available at the time,
  every six months since 2021, did as well as the fixed settings.
- **Late execution and higher costs:** acting 1 to 3 days late, or paying 2%
  per trade, lowered results modestly but did not change the picture.

### Read this before trusting those numbers

- **It is a backtest.** These are hypothetical results from applying today's
  rules to past prices.
- **The period flatters the approach.** ALGO fell about 95% from its 2021
  peak. A rule that steps aside in downtrends looks spectacular in a history
  dominated by downtrends. In a long bull market expect it to mostly hold
  ALGO and lose a little on false alarms: 2023 cost 14% of the ALGO.
- **About a third of round trips lose ALGO**, typically 5 to 20%. That is the
  price of avoiding the big declines.
- **Its blind spot is an ALGO-only rally in a weak market.** While the model
  is in USD it ignores ALGO's own price, so a sharp ALGO-specific rally means
  buying back higher. Worst case for ALGO so far was -21%; on other coins in
  the test single round trips lost up to 64%.
- **Few independent decisions.** Seven years contain only 14 round trips, all
  driven by the same handful of market turns.
- Selling may be a taxable event where you live.

This is a rule-based experiment, not financial advice.

## Running it yourself

No dependencies beyond Python 3.10+.

```
python3 -m algobot.run --dry-run       # show the current stance, change nothing
python3 -m algobot.backtest            # rebuild algo/data/backtest.json
python3 -m algobot.backtest --basket   # same rules on other altcoins
python3 -m unittest discover -s tests
```

## Files

| Path | What it is |
|---|---|
| `algobot/strategy.py` | The rules. Shared by the live bot and the backtest. |
| `algobot/config.py` | Every number the strategy uses. |
| `algobot/run.py` | The daily job: fetch, decide, notify, save. |
| `algobot/data.py` | Price data from Binance, Coinbase or Kraken (first that works). |
| `algobot/news.py`, `algobot/notify.py` | Headline context; ntfy and Telegram delivery. |
| `algobot/backtest.py` | Backtester. |
| `.github/workflows/algo-signal.yml` | Schedule: after each daily close, plus retries. |
| `algo/index.html` | Dashboard page. |
| `algo/data/` | State and dashboard data, committed by the workflow once a day. |

The workflow fails visibly (GitHub emails you) if it cannot fetch data, and
the dashboard shows a warning if its data is more than two days old.
