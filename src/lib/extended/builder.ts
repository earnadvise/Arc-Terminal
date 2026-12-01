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

// The dashboard lists every builder on Extended, so it is only used to confirm this is a builder account.
// Our own numbers come from our own trade list below.
interface RawDashboard {
  total?: { builderName?: string }[];
}

interface RawBuilderTrade {
  id: number | string;
  time: number;
  volume?: string | number | null;
  makerId?: number | null;
  takerId?: number | null;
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
  if (!dash?.total?.length) return null;

  const byDay = new Map<string, { volume: number; fees: number; users: Set<number> }>();
  const allUsers = new Set<number>();
  let feesEarned = 0;
  let totalVolume = 0;
  let tradesCounted = 0;
  let hitLimit = false;
  let cursor: string | undefined;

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
      const takerFee = num(t.takerBuilderFee);
      const makerFee = num(t.makerBuilderFee);
      const fee = takerFee + makerFee;
      const user = num(t.takerBuilderFee != null ? t.takerId : t.makerId);
      const volume = num(t.volume);
      feesEarned += fee;
      totalVolume += volume;
      tradesCounted += 1;
      if (user > 0) allUsers.add(user);
      const day = new Date(num(t.time)).toISOString().slice(0, 10);
      const d = byDay.get(day) ?? { volume: 0, fees: 0, users: new Set<number>() };
      d.volume += volume;
      d.fees += fee;
      if (user > 0) d.users.add(user);
      byDay.set(day, d);
    }
    if (rows.length < 1000) break;
    cursor = String(rows[rows.length - 1].id);
    if (page === MAX_PAGES - 1) hitLimit = true;
  }

  const daily: BuilderDay[] = Array.from(byDay, ([date, d]) => ({
    date,
    volume: d.volume,
    activeUsers: d.users.size,
    fees: d.fees,
  })).sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    name: 'Your builder account',
    totalVolume,
    activeUsers: allUsers.size,
    feesEarned,
    tradesCounted,
    hitLimit,
    daily,
  };
}
