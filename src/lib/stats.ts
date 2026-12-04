import type { BuilderTrade } from './referral/engine';

export interface DayStat { date: string; volume: number; trades: number; traders: number }
export interface PublicStats {
  generatedAt: number;
  totals: { volume: number; trades: number; traders: number };
  last7d: { volume: number; trades: number; traders: number };
  last30d: { volume: number; trades: number; traders: number };
  daily: DayStat[]; // last 30 days, oldest first, every day present
  firstTradeAt: number | null;
  truncated: boolean;
}

const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Public, anonymous numbers only. No wallet, client id or fee is returned. */
export function computeStats(trades: BuilderTrade[], now = Date.now(), truncated = false): PublicStats {
  const DAY = 86_400_000;
  const start30 = now - 29 * DAY;
  const days = new Map<string, { volume: number; trades: number; clients: Set<number> }>();
  for (let i = 29; i >= 0; i--) days.set(dayKey(now - i * DAY), { volume: 0, trades: 0, clients: new Set() });

  const all = new Set<number>();
  const w7 = new Set<number>();
  const w30 = new Set<number>();
  let volume = 0, v7 = 0, v30 = 0, t7 = 0, t30 = 0;
  let first: number | null = null;

  for (const t of trades) {
    if (!t.time) continue;
    volume += t.volume;
    all.add(t.clientId);
    if (first === null || t.time < first) first = t.time;
    if (t.time >= now - 7 * DAY) { v7 += t.volume; t7++; w7.add(t.clientId); }
    if (t.time >= start30) {
      v30 += t.volume; t30++; w30.add(t.clientId);
      const d = days.get(dayKey(t.time));
      if (d) { d.volume += t.volume; d.trades++; d.clients.add(t.clientId); }
    }
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    generatedAt: now,
    totals: { volume: r(volume), trades: trades.length, traders: all.size },
    last7d: { volume: r(v7), trades: t7, traders: w7.size },
    last30d: { volume: r(v30), trades: t30, traders: w30.size },
    daily: [...days.entries()].map(([date, d]) => ({ date, volume: r(d.volume), trades: d.trades, traders: d.clients.size })),
    firstTradeAt: first,
    truncated,
  };
}
