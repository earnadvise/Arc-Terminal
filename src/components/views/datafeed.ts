// Chart data for the TradingView library, taken from Extended.
// Every market (crypto, stocks, commodities, forex) uses the same source as the
// price header and the order book, so the numbers always agree.

const RESOLUTIONS = ['1', '5', '15', '30', '60', '120', '240', '1D'];

const INTERVAL_BY_RESOLUTION: Record<string, { interval: string; seconds: number }> = {
  '1': { interval: 'PT1M', seconds: 60 },
  '5': { interval: 'PT5M', seconds: 300 },
  '15': { interval: 'PT15M', seconds: 900 },
  '30': { interval: 'PT30M', seconds: 1800 },
  '60': { interval: 'PT1H', seconds: 3600 },
  '120': { interval: 'PT2H', seconds: 7200 },
  '240': { interval: 'PT4H', seconds: 14400 },
  '1D': { interval: 'P1D', seconds: 86400 },
  D: { interval: 'P1D', seconds: 86400 },
};

interface Bar { time: number; open: number; high: number; low: number; close: number; volume: number }

async function fetchBars(market: string, resolution: string, limit: number, endTime?: number): Promise<Bar[]> {
  const cfg = INTERVAL_BY_RESOLUTION[resolution] ?? INTERVAL_BY_RESOLUTION['60'];
  const params = new URLSearchParams({ market, interval: cfg.interval, limit: String(limit) });
  if (endTime) params.set('endTime', String(endTime));
  const res = await fetch(`/api/candles?${params.toString()}`);
  if (!res.ok) throw new Error('Candles unavailable');
  const json = await res.json();
  return Array.isArray(json.bars) ? json.bars : [];
}

const subscriptions = new Map<string, ReturnType<typeof setInterval>>();

const Datafeed = {
  onReady: (callback: (config: unknown) => void) => {
    setTimeout(() =>
      callback({
        supported_resolutions: RESOLUTIONS,
        exchanges: [{ value: 'Extended', name: 'Extended', desc: 'Extended' }],
        symbols_types: [{ name: 'perpetual', value: 'perpetual' }],
      }),
    );
  },

  searchSymbols: () => {},

  resolveSymbol: async (
    symbolName: string,
    onResolved: (info: unknown) => void,
    onError: (reason: string) => void,
  ) => {
    const market = symbolName.includes(':') ? symbolName.split(':')[1] : symbolName;
    try {
      const res = await fetch(`/api/candles?market=${encodeURIComponent(market)}&meta=1`);
      if (!res.ok) throw new Error('unknown market');
      const { tick } = await res.json();
      const decimals = String(tick).includes('.') ? String(tick).split('.')[1].replace(/0+$/, '').length || 1 : 0;
      const pricescale = Math.pow(10, decimals);
      onResolved({
        name: market,
        ticker: market,
        description: market,
        type: 'perpetual',
        session: '24x7',
        timezone: 'Etc/UTC',
        exchange: 'Extended',
        listed_exchange: 'Extended',
        minmov: Math.max(1, Math.round(Number(tick) * pricescale)),
        pricescale,
        has_intraday: true,
        has_daily: true,
        has_weekly_and_monthly: false,
        supported_resolutions: RESOLUTIONS,
        volume_precision: 2,
        data_status: 'streaming',
      });
    } catch {
      onError('This market is not available on Extended.');
    }
  },

  getBars: async (
    symbolInfo: { name: string },
    resolution: string,
    periodParams: { from: number; to: number; countBack?: number },
    onHistory: (bars: Bar[], meta: { noData: boolean }) => void,
    onError: (reason: string) => void,
  ) => {
    try {
      const cfg = INTERVAL_BY_RESOLUTION[resolution] ?? INTERVAL_BY_RESOLUTION['60'];
      const span = Math.ceil((periodParams.to - periodParams.from) / cfg.seconds) + 2;
      const limit = Math.min(1000, Math.max(periodParams.countBack ?? 0, span, 50));
      const bars = (await fetchBars(symbolInfo.name, resolution, limit, periodParams.to * 1000)).filter(
        (b) => b.time <= periodParams.to * 1000,
      );
      onHistory(bars, { noData: bars.length === 0 });
    } catch {
      onError('Could not load the chart data.');
    }
  },

  subscribeBars: (
    symbolInfo: { name: string },
    resolution: string,
    onRealtime: (bar: Bar) => void,
    subscribeUID: string,
  ) => {
    let lastTime = 0;
    const timer = setInterval(async () => {
      try {
        const bars = await fetchBars(symbolInfo.name, resolution, 2);
        const latest = bars[bars.length - 1];
        if (latest && latest.time >= lastTime) {
          lastTime = latest.time;
          onRealtime(latest);
        }
      } catch {
        // Keep the last bar. The next tick will try again.
      }
    }, 3000);
    subscriptions.set(subscribeUID, timer);
  },

  unsubscribeBars: (subscribeUID: string) => {
    const timer = subscriptions.get(subscribeUID);
    if (timer) clearInterval(timer);
    subscriptions.delete(subscribeUID);
  },
};

export default Datafeed;
