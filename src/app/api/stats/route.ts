import { NextResponse } from 'next/server';
import { fetchNewBuilderTrades } from '@/lib/referral/engine';
import { computeStats, type PublicStats } from '@/lib/stats';
import { getStore } from '@/lib/referral/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CACHE_KEY = 'stats:v1';
const FRESH_MS = 10 * 60 * 1000;
const MAX_PAGES = 30; // up to 30,000 trades

async function cached(): Promise<{ at: number; data: PublicStats } | null> {
  try { return await getStore().get<{ at: number; data: PublicStats }>(CACHE_KEY); } catch { return null; }
}

/** Public numbers about trading routed through ArcTerminalAI. Anonymous, cached for 10 minutes. */
export async function GET() {
  const key = process.env.EXTENDED_BUILDER_API_KEY;
  if (!key) return NextResponse.json({ message: 'Stats are not switched on yet.' }, { status: 503 });

  const hit = await cached();
  if (hit && Date.now() - hit.at < FRESH_MS) {
    return NextResponse.json(hit.data, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
  }
  try {
    const trades = await fetchNewBuilderTrades(key, BigInt(0), fetch, MAX_PAGES);
    const data = computeStats(trades, Date.now(), trades.length >= MAX_PAGES * 1000);
    try { await getStore().set(CACHE_KEY, { at: Date.now(), data }, { exSeconds: 3600 }); } catch { /* cache is optional */ }
    return NextResponse.json(data, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
  } catch {
    if (hit) return NextResponse.json(hit.data); // serve the last good numbers
    return NextResponse.json({ message: 'Stats are temporarily unavailable.' }, { status: 502 });
  }
}
