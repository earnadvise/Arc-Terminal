import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const BASE = 'https://api.starknet.extended.exchange/api/v1/info/markets';
const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; ArcTerminalAI)' };
const LEVELS = 14;
const TRADES = 30;

interface Level { price: string; qty: string }

/**
 * Real order book and recent trades for one Extended market (public data, no key needed).
 * Cached for a second so every viewer shares one upstream request.
 */
export async function GET(req: Request) {
  const market = new URL(req.url).searchParams.get('market') ?? '';
  if (!/^[A-Za-z0-9_]{1,24}-USD$/.test(market)) {
    return NextResponse.json({ error: 'invalid market' }, { status: 400 });
  }
  try {
    const [bookRes, tradesRes] = await Promise.all([
      fetch(`${BASE}/${market}/orderbook`, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(5000) }),
      fetch(`${BASE}/${market}/trades`, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(5000) }),
    ]);
    if (!bookRes.ok) throw new Error(`orderbook ${bookRes.status}`);
    const book = (await bookRes.json()) as { data?: { bid?: Level[]; ask?: Level[] } };
    // Trade ids are 64-bit numbers. Keep them as exact strings.
    const tradesText = tradesRes.ok ? await tradesRes.text() : '{"data":[]}';
    const trades = (JSON.parse(tradesText.replace(/"i"\s*:\s*(\d{16,})/g, '"i":"$1"')) as {
      data?: { i: string; S: string; T: number; p: string; q: string }[];
    }).data ?? [];
    const clean = (rows: Level[] | undefined) => (rows ?? []).slice(0, LEVELS).map(r => ({ price: String(r.price), qty: String(r.qty) }));
    return NextResponse.json(
      {
        market,
        bids: clean(book.data?.bid),
        asks: clean(book.data?.ask),
        trades: trades.slice(0, TRADES).map(t => ({ id: t.i, side: t.S, time: t.T, price: t.p, qty: t.q })),
      },
      { headers: { 'Cache-Control': 'public, s-maxage=1, stale-while-revalidate=3' } },
    );
  } catch {
    return NextResponse.json({ error: 'market data unavailable' }, { status: 502 });
  }
}
