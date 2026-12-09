/**
 * btc-ledger strategy runner.
 * Reads candles line-by-line from stdin via an import-free async generator (iterating process.stdin chunks),
 * updates asset states and trading logic, and writes decision JSON lines to stdout with drain handling.
 */

interface Candle {
  asset: string;
  t: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}

interface PendingOrder {
  side: 'buy' | 'sell';
  t: number;
  pct: number;
}

interface AssetState {
  closes: number[];
  held: boolean;
  pending: PendingOrder | null;
  entryPrice: number;
  peakCloseSinceEntry: number;
  stepsSinceExit: number;
}

// State tracker per asset
const assets: Record<string, AssetState> = {
  ETH: { closes: [], held: false, pending: null, entryPrice: 0, peakCloseSinceEntry: 0, stepsSinceExit: 999 },
  SOL: { closes: [], held: false, pending: null, entryPrice: 0, peakCloseSinceEntry: 0, stepsSinceExit: 999 },
  RAY: { closes: [], held: false, pending: null, entryPrice: 0, peakCloseSinceEntry: 0, stepsSinceExit: 999 },
};

// Strategy fixed parameters
const LONG = 32;       // 8 hours lookback (32 x 15m)
const SHORT = 8;       // 2 hours lookback (8 x 15m)
const MAX_POS = 2;     // Maximum concurrent held assets
const COOLDOWN = 8;    // Steps required since last exit before re-entering
const ENTRY_THRES = 0.01; // Long momentum > +1% required for entry
const EXIT_THRES = 0.0;   // Long momentum < 0% triggers exit
const STOP_PCT = 0.05;    // 5% trailing stop from peak close since entry
const SIZE = 33;          // Buy size percentage of total holdings

async function* readLines(stream: NodeJS.ReadableStream): AsyncGenerator<string, void, unknown> {
  let buffer = Buffer.alloc(0);
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    buffer = Buffer.concat([buffer, buf]);
    let newlineIndex: number;
    while ((newlineIndex = buffer.indexOf(0x0a)) !== -1) {
      const lineBuf = buffer.subarray(0, newlineIndex);
      buffer = buffer.subarray(newlineIndex + 1);
      yield lineBuf.toString('utf8');
    }
  }
  if (buffer.length > 0) {
    yield buffer.toString('utf8');
  }
}

async function writeLine(stream: NodeJS.WritableStream, data: string): Promise<void> {
  const ok = stream.write(data);
  if (!ok) {
    await new Promise<void>((resolve) => stream.once('drain', resolve));
  }
}

async function main() {
  for await (const line of readLines(process.stdin)) {
    const trimmed = line.trim();
    if (!trimmed) {
      await writeLine(process.stdout, JSON.stringify({ action: 'hold' }) + '\n');
      continue;
    }

    let candle: Candle;
    try {
      candle = JSON.parse(trimmed);
    } catch {
      await writeLine(process.stdout, JSON.stringify({ action: 'hold' }) + '\n');
      continue;
    }

    const state = assets[candle.asset];
    if (!state) {
      await writeLine(process.stdout, JSON.stringify({ action: 'hold' }) + '\n');
      continue;
    }

    // 1. Order execution state tracking
    if (state.pending !== null) {
      const fillTime = state.pending.t + 900000; // t + 15 minutes
      if (candle.t === fillTime) {
        // Order fills at this candle's open
        const openVal = Number(candle.open);
        if (state.pending.side === 'buy') {
          state.held = true;
          state.entryPrice = openVal;
          state.peakCloseSinceEntry = openVal;
        } else if (state.pending.side === 'sell') {
          state.held = false;
          state.stepsSinceExit = 0;
        }
        state.pending = null;
      } else if (candle.t > fillTime) {
        // Order rejected (no candle at expected fill time)
        state.pending = null;
      }
    }

    // 2. Update closes and track metrics
    const closeVal = Number(candle.close);
    if (state.held) {
      state.peakCloseSinceEntry = Math.max(state.peakCloseSinceEntry, closeVal);
    } else {
      state.stepsSinceExit++;
    }

    state.closes.push(closeVal);
    if (state.closes.length > 96) {
      state.closes.shift();
    }

    // Compute momentums
    let longMom: number | null = null;
    let shortMom: number | null = null;
    if (state.closes.length >= LONG + 1) {
      longMom = state.closes[state.closes.length - 1] / state.closes[state.closes.length - 1 - LONG] - 1;
    }
    if (state.closes.length >= SHORT + 1) {
      shortMom = state.closes[state.closes.length - 1] / state.closes[state.closes.length - 1 - SHORT] - 1;
    }

    // 3. Universe regime filter: average long momentum of all assets with enough history must be > 0
    let totalLongMom = 0;
    let validAssetCount = 0;
    for (const a of Object.values(assets)) {
      if (a.closes.length >= LONG + 1) {
        const m = a.closes[a.closes.length - 1] / a.closes[a.closes.length - 1 - LONG] - 1;
        totalLongMom += m;
        validAssetCount++;
      }
    }
    const avgLongMom = validAssetCount > 0 ? totalLongMom / validAssetCount : 0;
    const regimePass = validAssetCount > 0 && avgLongMom > 0;

    // Count currently held positions
    let heldCount = 0;
    for (const a of Object.values(assets)) {
      if (a.held) heldCount++;
    }

    // 4. Decision logic
    // If an order is currently pending, hold until fill/rejection resolution
    if (state.pending !== null) {
      await writeLine(process.stdout, JSON.stringify({ action: 'hold' }) + '\n');
      continue;
    }

    if (state.held) {
      // Exit checks
      if ((longMom !== null && longMom < EXIT_THRES) || (closeVal <= state.peakCloseSinceEntry * (1 - STOP_PCT))) {
        state.pending = { side: 'sell', t: candle.t, pct: 100 };
        await writeLine(process.stdout, JSON.stringify({ action: 'sell', pct: 100 }) + '\n');
        continue;
      } else {
        await writeLine(process.stdout, JSON.stringify({ action: 'hold' }) + '\n');
        continue;
      }
    } else {
      // Entry checks
      const canEnter = 
        heldCount < MAX_POS &&
        state.stepsSinceExit >= COOLDOWN &&
        longMom !== null && longMom > ENTRY_THRES &&
        shortMom !== null && shortMom > 0 &&
        regimePass;

      if (canEnter) {
        state.pending = { side: 'buy', t: candle.t, pct: SIZE };
        await writeLine(process.stdout, JSON.stringify({ action: 'buy', pct: SIZE }) + '\n');
        continue;
      } else {
        await writeLine(process.stdout, JSON.stringify({ action: 'hold' }) + '\n');
        continue;
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
