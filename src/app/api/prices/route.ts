import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

interface PriceData {
  lastPrice: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
}

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; ArcTerminalAI)' };
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Extended's own prices, because that is where orders are filled. Gold, silver, FX and the rest come from here. */
async function fromExtended(out: Record<string, PriceData>) {
  const res = await fetch('https://api.starknet.extended.exchange/api/v1/info/markets', { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`Extended ${res.status}`);
  const body = (await res.json()) as { data?: { name: string; active?: boolean; marketStats?: Record<string, string> }[] };
  for (const m of body.data ?? []) {
    const s = m.marketStats;
    if (!s || m.active === false) continue;
    const price = num(s.lastPrice) || num(s.markPrice);
    if (!(price > 0)) continue;
    const base = m.name.replace(/-USD$/, '');
    const row: PriceData = {
      lastPrice: price,
      change24h: Number((num(s.dailyPriceChangePercentage) * 100).toFixed(2)),
      high24h: num(s.dailyHigh),
      low24h: num(s.dailyLow),
      volume24h: Math.round(num(s.dailyVolume)),
    };
    out[`${base}-PERP`] = row;
    out[`${base.toLowerCase()}-PERP`] = row; // the app writes gold, silver and FX in lower case
  }
}

/** Hyperliquid only fills in crypto markets that Extended does not list, so every row still has a price. */
async function fillFromHyperliquid(out: Record<string, PriceData>) {
  const res = await fetch('https://api.hyperliquid.xyz/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'metaAndAssetCtxs' }),
    cache: 'no-store',
    signal: AbortSignal.timeout(3500),
  });
  if (!res.ok) return;
  const [meta, ctxs] = (await res.json()) as [{ universe: { name: string }[] }, Record<string, string>[]];
  meta.universe.forEach((coin, i) => {
    const ctx = ctxs[i];
    const key = `${coin.name}-PERP`;
    if (!ctx || out[key]) return;
    const mark = num(ctx.markPx);
    const prev = num(ctx.prevDayPx);
    if (!(mark > 0)) return;
    out[key] = {
      lastPrice: mark,
      change24h: prev > 0 ? Number((((mark - prev) / prev) * 100).toFixed(2)) : 0,
      high24h: 0,
      low24h: 0,
      volume24h: Math.round(num(ctx.dayNtlVlm)),
    };
  });
}

export async function GET() {
  const result: Record<string, PriceData> = {};
  const [ext] = await Promise.allSettled([fromExtended(result)]);
  try {
    await fillFromHyperliquid(result);
  } catch {
    /* optional */
  }
  if (Object.keys(result).length === 0) {
    // No invented prices. The app keeps the last real ones it has.
    return NextResponse.json({ error: ext.status === 'rejected' ? 'prices unavailable' : 'no prices' }, { status: 502 });
  }
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, s-maxage=2, stale-while-revalidate=6' },
  });
}
