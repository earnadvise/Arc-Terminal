import { NextResponse } from 'next/server';

// Candles for the chart, taken from Extended so the chart, the price header and
// the order book all use the same market. Public data only, no keys.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EXTENDED = 'https://api.starknet.extended.exchange/api/v1/info';
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; ArcTerminalAI)', Accept: 'application/json' };
const MARKET_RE = /^[A-Za-z0-9_]{1,24}-USD$/;
const INTERVALS = new Set(['PT1M', 'PT5M', 'PT15M', 'PT30M', 'PT1H', 'PT2H', 'PT4H', 'P1D']);

interface RawCandle { o: string; h: string; l: string; c: string; v?: string; T: number }

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const market = searchParams.get('market') ?? '';
  if (!MARKET_RE.test(market)) return NextResponse.json({ error: 'Invalid market.' }, { status: 400 });

  try {
    // Symbol details for the chart: the smallest price step.
    if (searchParams.get('meta') === '1') {
      const res = await fetch(`${EXTENDED}/markets?market=${encodeURIComponent(market)}`, { headers: HEADERS, cache: 'no-store' });
      const json = await res.json().catch(() => null);
      const m = json?.data?.[0];
      if (!m) return NextResponse.json({ error: 'Market not found.' }, { status: 404 });
      return NextResponse.json(
        { name: m.name, tick: String(m.tradingConfig?.minPriceChange ?? '0.01') },
        { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } },
      );
    }

    const interval = searchParams.get('interval') ?? 'PT1H';
    if (!INTERVALS.has(interval)) return NextResponse.json({ error: 'Invalid interval.' }, { status: 400 });
    const limit = Math.min(1000, Math.max(1, Number(searchParams.get('limit')) || 300));
    const endTimeRaw = Number(searchParams.get('endTime'));
    const endTime = Number.isFinite(endTimeRaw) && endTimeRaw > 0 ? Math.floor(endTimeRaw) : undefined;

    const url = `${EXTENDED}/candles/${encodeURIComponent(market)}/trades?interval=${interval}&limit=${limit}${endTime ? `&endTime=${endTime}` : ''}`;
    const res = await fetch(url, { headers: HEADERS, cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.status !== 'OK' || !Array.isArray(json.data)) {
      return NextResponse.json({ error: 'Candles are not available right now.' }, { status: 502 });
    }

    // Extended sends newest first. The chart wants oldest first.
    const bars = (json.data as RawCandle[])
      .map((c) => ({ time: c.T, open: Number(c.o), high: Number(c.h), low: Number(c.l), close: Number(c.c), volume: Number(c.v ?? 0) }))
      .filter((b) => [b.open, b.high, b.low, b.close].every(Number.isFinite))
      .sort((a, b) => a.time - b.time);

    const recent = !endTime || Date.now() - endTime < 120_000;
    return NextResponse.json(
      { bars },
      { headers: { 'Cache-Control': recent ? 'public, s-maxage=2, stale-while-revalidate=5' : 'public, s-maxage=60, stale-while-revalidate=120' } },
    );
  } catch {
    return NextResponse.json({ error: 'Candles are not available right now.' }, { status: 502 });
  }
}
