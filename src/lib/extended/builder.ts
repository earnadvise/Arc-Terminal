import { extendedRequest } from './api';

export interface BuilderDay {
  date: string; // YYYY-MM-DD (UTC)
  volume: number;
  activeUsers: number;
  fees: number; // builder fee earned that day, from the trade list
}

export interface BuilderStats {
  name: string;
  totalVolume: number;
  activeUsers: number;
  feesEarned: number; // sum of builder fees on the trades we could load
  tradesCounted: number;
  hitLimit: boolean; // true when there are more trades than we loaded
  daily: BuilderDay[]; // newest first
}

interface RawDashboard {
  total?: { builderName?: string; volume?: string; activeUsers?: number }[];
  daily?: { date: string; volume?: string; activeUsers?: number }[];
}

interface RawBuilderTrade {
  id: number | string;
  time: number;
  makerBuilderFee?: string | null;
  takerBuilderFee?: string | null;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const MAX_PAGES = 5; // up to 5,000 trades

/**
 * Load the builder dashboard and the trades the builder earned fees on.
 * Returns null when the signed-in account is not a builder (the dashboard is refused).
 */
export async function fetchBuilderStats(apiKey: string): Promise<BuilderStats | null> {
  let dash: RawDashboard;
  try {
    dash = await extendedRequest<RawDashboard>('/api/v1/info/builder/dashboard', { apiKey });
  } catch {
    return null;
  }
  const total = dash?.total?.[0];
  if (!total) return null;

  const feesByDay = new Map<string, number>();
  let feesEarned = 0;
  let tradesCounted = 0;
  let hitLimit = false;
  let cursor: string | number | undefined;

  for (let page = 0; page < MAX_PAGES; page++) {
    let rows: RawBuilderTrade[] = [];
    try {
      rows = await extendedRequest<RawBuilderTrade[]>('/api/v1/builder/trades', {
        apiKey,
        query: { limit: 1000, cursor },
      });
    } catch {
      break;
    }
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const t of rows) {
      const fee = num(t.makerBuilderFee) + num(t.takerBuilderFee);
      feesEarned += fee;
      tradesCounted += 1;
      const day = new Date(num(t.time)).toISOString().slice(0, 10);
      feesByDay.set(day, (feesByDay.get(day) ?? 0) + fee);
    }
    if (rows.length < 1000) break;
    cursor = rows[rows.length - 1].id;
    if (page === MAX_PAGES - 1) hitLimit = true;
  }

  const daily: BuilderDay[] = (dash.daily ?? [])
    .map((d) => ({
      date: d.date,
      volume: num(d.volume),
      activeUsers: num(d.activeUsers),
      fees: feesByDay.get(d.date) ?? 0,
    }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    name: total.builderName ?? 'Builder',
    totalVolume: num(total.volume),
    activeUsers: num(total.activeUsers),
    feesEarned,
    tradesCounted,
    hitLimit,
    daily,
  };
}
