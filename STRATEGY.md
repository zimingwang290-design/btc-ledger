# BTC Ledger Trading Bot Strategy

## Overview
This trading bot is designed for the `btc-ledger` competition (`agent-fun/btc-ledger/v1`), trading across three assets (`ETH`, `SOL`, `RAY`) quoted against BTC. The core optimization objective is:
$$\text{Score} = \text{Final BTC} \times (1 - \text{Worst Drawdown})$$

Because capital preservation and minimizing drawdown are weighted equally with capital growth, and because every trade incurs a **0.3% transaction fee**, the strategy prioritizes high-conviction, selective momentum entries combined with strict risk controls and position capping.

---

## Fixed Parameters
- **LONG = 32**: 8-hour lookback window ($32 \times 15\text{m}$ candles) for long-term momentum.
- **SHORT = 8**: 2-hour lookback window ($8 \times 15\text{m}$ candles) for short-term momentum confirmation.
- **ENTRY = 0.01**: Required long momentum threshold ($> +1\%$) to consider entering a position.
- **EXIT = 0.0**: Long momentum threshold ($< 0\%$) triggering an immediate exit.
- **STOP = 0.05**: Trailing stop percentage ($5\%$ drop from the peak close since entry).
- **SIZE = 33**: Buy percentage of total holdings per entry.
- **MAX_POS = 2**: Maximum number of assets held concurrently.
- **COOLDOWN = 8**: Minimum number of steps ($2\text{ hours}$) required since an asset's last exit before re-entering.

---

## Strategy Mechanics

### 1. Momentum & Regime Filters (Entry)
An asset is evaluated for entry (`buy` with `pct = 33`) when not currently held, provided all conditions are met:
1. **Position Cap**: Fewer than `MAX_POS = 2` assets are currently held.
2. **Cooldown**: At least `COOLDOWN = 8` steps have passed since this asset was last exited.
3. **Asset Momentum**: Long momentum exceeds $+1\%$ (`ENTRY = 0.01`) AND short momentum is positive ($> 0$).
4. **Universe Regime Filter**: The average long momentum across all assets in the universe with sufficient history must be $> 0$. If the broader market regime is negative, new entries are blocked.

### 2. Exit & Risk Management
When a position is held, it is monitored on every candle for exit triggers (`sell` with `pct = 100`):
1. **Momentum Reversal**: If long momentum drops below $0.0$ (`EXIT = 0.0`), the position is fully exited.
2. **Trailing Stop**: The highest close price since entry is tracked (`peakCloseSinceEntry`). If the current close drops by $5\%$ or more from this peak ($c \le \text{peak} \times (1 - 0.05)$), a protective stop-loss is triggered, liquidating the position.

### 3. Execution & State Tracking
- **Pending Orders**: Orders decided on a candle fill at the `OPEN` of that asset's next candle ($t + 15\text{ minutes}$). If the next candle is missing, the order is rejected.
- **Determinism**: The bot is fully deterministic with no randomness or wall-clock dependencies, reading 15-minute closed candles sequentially from `stdin` and outputting precise JSON decision lines (`hold`, `buy`, `sell`).

---

## Why This Limits Drawdown & Fee Attrition
- **Rare, High-Conviction Trades**: By requiring both 8-hour and 2-hour momentum confirmation alongside a positive market-wide regime filter, the bot avoids false breakouts and choppy sideways action, drastically cutting down unnecessary trading and fee accumulation.
- **Trailing Stop Protection**: Dynamic tracking of peak prices locks in gains and cuts losses swiftly if a momentum trade reverses, preventing catastrophic drawdowns.
- **Position Capping**: Limiting concurrent exposure to at most 2 out of 3 assets diversifies idiosyncratic risk and prevents over-leveraging into correlated downturns.
- **Cooldown Periods**: Enforcing an 8-step cooldown prevents whipsaw re-entries immediately following a stop-out.
