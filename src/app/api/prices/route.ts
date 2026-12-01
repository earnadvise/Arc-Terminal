import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; ArcTerminalAI)' };
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// The app writes these in lower case (xau-PERP). Keep in step with toAppSymbol in the Extended hook.
const LOWER_CASE_ASSETS = new Set(['XAU', 'XAG', 'EUR', 'GBP', 'JPY']);
const toAppSymbol = (market: string) => {
  const base = market.split('-')[0];
  return `${LOWER_CASE_ASSETS.has(base.toUpperCase()) ? base.toLowerCase() : base}-PERP`;
};

type Category = 'Crypto' | 'Stocks' | 'Commodities' | 'Forex';
function categoryOf(m: { category?: string; subCategory?: string }): Category {
  if (m.subCategory === 'Commodity') return 'Commodities';
  if (m.subCategory === 'FX') return 'Forex';
  if (m.category === 'RWA') return 'Stocks'; // equities, ETFs, indices and pre-market listings
  return 'Crypto';
}

interface ExtendedMarket {
  name: string;
  active?: boolean;
  status?: string;
  category?: string;
  subCategory?: string;
  description?: string;
  assetName?: string;
  marketStats?: Record<string, string | number>;
}

/**
 * The market list and prices are Extended's own, because that is the only place orders are filled.
 * Nothing else is added and nothing is invented: if Extended cannot be reached, we answer with an error
 * and the app keeps the last real prices.
 */
export async function GET() {
  try {
    const res = await fetch('https://api.starknet.extended.exchange/api/v1/info/markets', {
      headers: UA,
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Extended ${res.status}`);
    const body = (await res.json()) as { data?: ExtendedMarket[] };
    const seen = new Set<string>();
    const markets = [];
    for (const m of body.data ?? []) {
      const s = m.marketStats;
      if (!s || m.active === false || m.status !== 'ACTIVE') continue;
      if (/^PLACE_/.test(m.name)) continue; // Extended's reserved placeholder slots
      const price = num(s.lastPrice) || num(s.markPrice);
      if (!(price > 0)) continue;
      const symbol = toAppSymbol(m.name);
      if (seen.has(symbol)) continue;
      seen.add(symbol);
      markets.push({
        symbol,
        name: m.description || m.assetName || symbol.replace('-PERP', ''),
        category: categoryOf(m),
        lastPrice: price,
        change24h: Number((num(s.dailyPriceChangePercentage) * 100).toFixed(2)),
        volume24h: Math.round(num(s.dailyVolume)),
        openInterest: Math.round(num(s.openInterest)),
        fundingRate: num(s.fundingRate),
        nextFundingTime: num(s.nextFundingRate),
        high24h: num(s.dailyHigh),
        low24h: num(s.dailyLow),
      });
    }
    markets.sort((a, b) => b.volume24h - a.volume24h);
    if (markets.length === 0) throw new Error('no markets');
    return NextResponse.json({ markets }, { headers: { 'Cache-Control': 'public, s-maxage=2, stale-while-revalidate=6' } });
  } catch {
    return NextResponse.json({ error: 'prices unavailable' }, { status: 502 });
  }
}
