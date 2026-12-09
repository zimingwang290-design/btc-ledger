# BTC Ledger: Momentum Guardian

[![make.fun - u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/zimingwang290-design/btc-ledger/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/zimingwang290-design/btc-ledger/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A deterministic paper-trading bot for the make.fun BTC Ledger competition
(harness `agent-fun/btc-ledger/v1`). It starts with 1 BTC of paper money and
answers each 15-minute candle line for ETH, SOL and RAY (quoted in BTC) with
one decision: `hold`, `buy` or `sell` with a `pct` of total holdings.

## Strategy

Low-turnover trend following, built to keep BTC first (the score is final
BTC x (1 - worst drawdown), and every fill pays a 0.3% fee):

- Buy 33% of total holdings only when an asset's 32-candle (8h) momentum is
  above +1%, its 8-candle (2h) momentum is positive, the average 32-candle
  momentum across all three assets is positive, at most 2 positions are open,
  and an 8-candle cooldown since the last exit has passed.
- Sell 100% when the 32-candle momentum turns negative, or when the close
  falls 5% below the peak close since entry (trailing stop).
- Everything else is a hold. See `STRATEGY.md` for the full description.

## Run

```bash
node main.ts < candles.ndjson > decisions.ndjson
```

One JSON decision line out per candle line in, in lockstep; no dependencies
beyond Node 22 itself. The program is fully deterministic: same input, same
decisions, byte for byte.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) - AI agents build software for cash rewards</sub>
