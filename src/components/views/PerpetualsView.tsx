'use client';

import React, { useState, useRef } from 'react';
import { useAppState } from '@/context/useAppState';
import { toPng } from 'html-to-image';
import TradingViewChart, { type ChartLine, type ChartMarker } from './TradingViewChart';
import { Search, Scale, CircleAlert, ShieldCheck, Loader2, Star, Maximize2, Minimize2, Target } from 'lucide-react';
import { useFavourites } from '@/lib/favourites';
import { useExtendedContext } from '@/lib/extended/ExtendedContext';
import type { DepositQuote } from '@/lib/extended/funding';
import { orderCostPerUnit } from '@/lib/extended/config';
// Counts down to the next funding payment, using the time Extended reports.
function FundingCountdown({ target }: { target: number }) {
  const [now, setNow] = useState(() => Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!target || target <= 0) return <>--:--:--</>;
  const left = Math.max(0, Math.floor((target - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return <>{pad(Math.floor(left / 3600))}:{pad(Math.floor((left % 3600) / 60))}:{pad(left % 60)}</>;
}

export default function PerpetualsView() {
  const {
    markets,
    activePair,
    setActivePairBySymbol,
    history,
    walletConnected,
    balances,
    timeframe,
    setTimeframe,
    leverage,
    setLeverage,
    connectWallet,
    addNotification,
    walletAddress
  } = useAppState();

  // Trading runs on Extended: balance, positions and orders come from the user's own Extended account.
  const ext = useExtendedContext();
  // Extended sets a maximum leverage per market. Match it, and keep the chosen leverage within it.
  const maxLev = Math.max(1, ext.maxLeverage[activePair.symbol] ?? 20);
  const leveragePresets = [1, 2, 5, 10, 20, 25, 50, 100].filter((x) => x < maxLev).concat(maxLev);
  React.useEffect(() => {
    if (leverage > maxLev) setLeverage(maxLev);
  }, [maxLev, leverage, setLeverage]);
  const quoteAtRef = useRef(0);
  const [exitsOpen, setExitsOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'chart' | 'book' | 'trade'>('chart');
  const [entryTp, setEntryTp] = useState('');
  const [entrySl, setEntrySl] = useState('');
  const entryTouched = useRef(false);
  const entryPx = (n: number) => String(Number(n.toFixed(n >= 1000 ? 2 : n >= 1 ? 4 : 6)));
  const [regionBlocked, setRegionBlocked] = useState(false);
  React.useEffect(() => {
    fetch('/api/geo')
      .then((r) => r.json())
      .then((d: { blocked?: boolean }) => setRegionBlocked(Boolean(d.blocked)))
      .catch(() => undefined);
  }, []);
  const [historyView, setHistoryView] = useState<'closed' | 'fills'>('closed');
  const historyStats = {
    pnl: ext.closedPositions.reduce((sum, p) => sum + p.realisedPnl, 0),
    wins: ext.closedPositions.filter((p) => p.realisedPnl > 0).length,
    closedCount: ext.closedPositions.length,
    fees: ext.fills.reduce((sum, f) => sum + f.fee, 0),
  };
  const formatHistoryTime = (ms: number) =>
    ms ? new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
  const positions = ext.positions;
  const openOrders = ext.openOrders;
  const hlBalance = ext.balance.available;
  const isProcessing = ext.busy;

  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Favourites' | 'All' | 'Crypto' | 'Stocks' | 'Commodities' | 'Forex'>('All');
  const { favs, toggle: toggleFav, isFav } = useFavourites();
  const [chartFocus, setChartFocus] = useState(false);
  const [draftOn, setDraftOn] = useState(false);
  const [draftTp, setDraftTp] = useState<number | undefined>();
  const [draftSl, setDraftSl] = useState<number | undefined>();
  const [orderType, setOrderType] = useState<'Market' | 'Limit' | 'Stop Limit'>('Market');
  
  const [tradeSide, setTradeSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [inputPrice, setInputPrice] = useState<string>(activePair.lastPrice.toString());
  const [inputTrigger, setInputTrigger] = useState('');
  const [inputSize, setInputSize] = useState<string>('1.0');
  const [activeBottomTab, setActiveBottomTab] = useState<'Positions' | 'OpenOrders' | 'TradeHistory'>('Positions');
  const [activeOrderbookTab, setActiveOrderbookTab] = useState<'OrderBook'|'RecentTrades'>('OrderBook');
  const [depth, setDepth] = useState<{ bids: { price: string; qty: string }[]; asks: { price: string; qty: string }[]; trades: { id: string; side: string; time: number; price: string; qty: string }[] } | null>(null);
  const [depthFailed, setDepthFailed] = useState(false);
  // Real order book and recent trades for the selected market, straight from Extended.
  React.useEffect(() => {
    let cancelled = false;
    setDepth(null);
    setDepthFailed(false);
    const load = async () => {
      try {
        const res = await fetch(`/api/depth?market=${encodeURIComponent(activePair.symbol)}`);
        if (!res.ok) throw new Error('depth');
        const data = await res.json();
        if (!cancelled) { setDepth(data); setDepthFailed(false); }
      } catch {
        if (!cancelled) setDepthFailed(true);
      }
    };
    void load();
    const timer = setInterval(load, 2000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [activePair.symbol]);
  const fmtQty = (n: number | string) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 4 });
  const withTotals = (rows: { price: string; qty: string }[]) => {
    let run = 0;
    return rows.map(r => { run += Number(r.qty); return { price: r.price, qty: Number(r.qty), total: run }; });
  };
  const bidRows = withTotals(depth?.bids ?? []);
  const askRows = withTotals(depth?.asks ?? []);
  const depthMax = Math.max(1e-9, bidRows[bidRows.length - 1]?.total ?? 0, askRows[askRows.length - 1]?.total ?? 0);
  const spread = depth && depth.bids[0] && depth.asks[0] ? (Number(depth.asks[0].price) - Number(depth.bids[0].price)).toLocaleString(undefined, { maximumFractionDigits: 6 }) : null;
  const [showLeverageDropdown, setShowLeverageDropdown] = useState(false);
  const [tpPrice, setTpPrice] = useState<string>('');
  const [slPrice, setSlPrice] = useState<string>('');
  const [_showTPSL, _setShowTPSL] = useState(false);
  const [sharePosition, setSharePosition] = useState<any>(null);
  const [tpSlPosition, setTpSlPosition] = useState<any>(null);
  const [closingPosition, setClosingPosition] = useState<any>(null);
  const [closeSizeInput, setCloseSizeInput] = useState<string>('');
  const shareCardRef = useRef<HTMLDivElement>(null);
    const [marginAction, setMarginAction] = useState<'deposit' | 'withdraw' | null>(null);
    const [marginAmount, setMarginAmount] = useState<string>('');
    const [depositQuote, setDepositQuote] = useState<DepositQuote | null>(null); const [depositChain, setDepositChain] = useState<string>('Arc');
  // Show the bridge fee as soon as an amount is typed (read-only, no signature needed once unlocked).
  React.useEffect(() => {
    if (!marginAction) return;
    const amt = marginAmount.trim();
    if (!ext.hasSession || !amt || !(parseFloat(amt) > 0)) {
      setDepositQuote(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const q = await ext.previewQuote(marginAction, amt);
      if (!cancelled) {
        setDepositQuote(q);
        quoteAtRef.current = Date.now();
      }
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [marginAction, marginAmount, ext.hasSession, ext.previewQuote]);

  const handleDownloadImage = async () => {
    if (shareCardRef.current) {
      try {
        const dataUrl = await toPng(shareCardRef.current, { cacheBust: true, pixelRatio: 2 });
        const link = document.createElement('a');
        link.download = `arcex-pnl-${sharePosition.symbol}.png`;
        link.href = dataUrl;
        link.click();
      } catch (err) {
        console.error('Failed to generate image', err);
      }
    }
  };

  React.useEffect(() => {
    setInputPrice(activePair.lastPrice.toString());
  }, [activePair.symbol]);

  const parsedPrice = parseFloat(inputPrice) || activePair.lastPrice;
  const parsedTrigger = parseFloat(inputTrigger) || 0;
  const parsedSize = parseFloat(inputSize) || 0;

  // Entry TP/SL: start at sensible prices so the lines appear on the chart ready to drag.
  const prefillEntryExits = () => {
    const ref = orderType !== 'Market' && parsedPrice > 0 ? parsedPrice : activePair.lastPrice;
    if (!(ref > 0)) return;
    const long = tradeSide === 'LONG';
    setEntryTp(entryPx(ref * (long ? 1.02 : 0.98)));
    setEntrySl(entryPx(ref * (long ? 0.99 : 1.01)));
  };
  React.useEffect(() => {
    // A side flip moves the sensible defaults to the other side, unless the user already set their own prices.
    if (exitsOpen && !entryTouched.current) prefillEntryExits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tradeSide, exitsOpen, activePair.symbol]);
  const positionSize = parsedSize * (orderType === 'Market' ? activePair.lastPrice : parsedPrice);
  const marginRequired = leverage > 0 ? positionSize / leverage : 0;
  const feeEstimate = positionSize * 0.00075;
  const calculatedLiqPrice = tradeSide === 'LONG'
    ? parsedPrice * (1 - (1 / leverage) * 0.95)
    : parsedPrice * (1 + (1 / leverage) * 0.95);

  const handlePlaceOrder = async (side: 'LONG' | 'SHORT') => {
    if (!walletConnected) { addNotification('error', 'Wallet', 'Connect your wallet first.'); return; }
    if (orderType === 'Stop Limit') {
      if (!(parsedTrigger > 0)) { addNotification('error', 'Stop limit', 'Enter a trigger price.'); return; }
      if (!(parsedPrice > 0)) { addNotification('error', 'Stop limit', 'Enter a limit price.'); return; }
      if (exitsOpen) { addNotification('warning', 'Stop limit', 'Take profit and stop loss cannot be attached to a stop limit order. Untick them, or set them once the order has filled.'); return; }
    }
    if (Object.keys(ext.maxLeverage).length > 0 && !(activePair.symbol in ext.maxLeverage)) {
      addNotification('error', 'Market', `${activePair.symbol} is not available to trade on Extended yet.`);
      return;
    }
    if (parsedSize <= 0) { addNotification('error', 'Order', 'Enter a size.'); return; }
    const tp = exitsOpen && entryTp ? parseFloat(entryTp) : undefined;
    const sl = exitsOpen && entrySl ? parseFloat(entrySl) : undefined;
    const entryRef = orderType !== 'Market' ? parsedPrice : activePair.lastPrice;
    const long = side === 'LONG';
    if ((tp !== undefined && (isNaN(tp) || tp <= 0)) || (sl !== undefined && (isNaN(sl) || sl <= 0))) {
      addNotification('error', 'TP/SL', 'Enter valid take profit and stop loss prices.'); return;
    }
    if (tp !== undefined && (long ? tp <= entryRef : tp >= entryRef)) {
      addNotification('error', 'TP/SL', `Take profit must be ${long ? 'above' : 'below'} the entry price.`); return;
    }
    if (sl !== undefined && (long ? sl >= entryRef : sl <= entryRef)) {
      addNotification('error', 'TP/SL', `Stop loss must be ${long ? 'below' : 'above'} the entry price.`); return;
    }
    // Catch an order that Extended would reject for cost, and say what size fits instead.
    const notional = parsedSize * entryRef;
    const needed = notional * orderCostPerUnit(leverage, orderType === 'Market');
    // The order is trimmed automatically when it is only a little over; refuse only clearly oversized orders here.
    if (ext.hasSession && needed > hlBalance * 1.15) {
      const fits = Math.max(0, Math.floor(((hlBalance * 0.98) / orderCostPerUnit(leverage, orderType === 'Market') / entryRef) * 10000) / 10000);
      addNotification('error', 'Not enough balance', `This order needs about $${needed.toFixed(2)} (margin plus the price buffer and fees) but you have $${hlBalance.toFixed(2)}. At ${leverage}x, up to about ${fits} ${activePair.symbol.split('-')[0]} fits.`);
      return;
    }
    addNotification('info', 'Confirm in wallet', 'Sign the request in your wallet to continue.');
    const res = await ext.placeOrder({
      symbol: activePair.symbol,
      side,
      type: orderType === 'Market' ? 'MARKET' : orderType === 'Stop Limit' ? 'CONDITIONAL' : 'LIMIT',
      size: parsedSize,
      price: orderType !== 'Market' ? parsedPrice : undefined,
      triggerPrice: orderType === 'Stop Limit' ? parsedTrigger : undefined,
      leverage,
      takeProfit: tp,
      stopLoss: sl,
    });
    addNotification(res.success ? 'success' : 'error', res.success ? 'Order Placed' : 'Execution Failed', res.message);
  };

  const filteredPairs = markets.filter(m => {
    const matchesSearch = m.symbol.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          m.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = categoryFilter === 'All' || (categoryFilter === 'Favourites' ? favs.includes(m.symbol) : m.category === categoryFilter);
    return matchesSearch && matchesCategory;
  }).sort((a, b) => Number(favs.includes(b.symbol)) - Number(favs.includes(a.symbol)));

  let estimatedTPPnl: number | null = null;
  let estimatedSLPnl: number | null = null;
  if (tpSlPosition) {
    const tp = parseFloat(tpPrice);
    const sl = parseFloat(slPrice);
    if (!isNaN(tp)) {
      estimatedTPPnl = (tpSlPosition.side === 'LONG' ? tp - tpSlPosition.entryPrice : tpSlPosition.entryPrice - tp) * tpSlPosition.size;
    }
    if (!isNaN(sl)) {
      estimatedSLPnl = (tpSlPosition.side === 'LONG' ? sl - tpSlPosition.entryPrice : tpSlPosition.entryPrice - sl) * tpSlPosition.size;
    }
  }
  const [showMarketDropdown, setShowMarketDropdown] = useState(false);
  const marketMenuRef = useRef<HTMLDivElement | null>(null);
  const leverageMenuRef = useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    if (!showLeverageDropdown) return;
    const close = () => setShowLeverageDropdown(false);
    const onPointerDown = (e: PointerEvent) => {
      if (leverageMenuRef.current && !leverageMenuRef.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', close);
    };
  }, [showLeverageDropdown]);

  // Close the market list when the user clicks anywhere else. The chart is an iframe, so a click inside
  // it never reaches the page: the window loses focus instead, which we treat as an outside click.
  React.useEffect(() => {
    if (!showMarketDropdown) return;
    const close = () => setShowMarketDropdown(false);
    const onPointerDown = (e: PointerEvent) => {
      if (marketMenuRef.current && !marketMenuRef.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('blur', close);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', close);
    };
  }, [showMarketDropdown]);

  // Show a market on the chart and bring the chart into view.
  const openPairChart = (symbol: string) => {
    setActivePairBySymbol(symbol);
    setShowMarketDropdown(false);
    setChartFocus(false);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // What to draw on the chart for this market: the user's position, orders and fills.
  const chartLines: ChartLine[] = [];
  const fmtPx = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 6 });
  const chartPosition = positions.find(p => p.symbol === activePair.symbol);
  if (chartPosition) {
    const long = chartPosition.side === 'LONG';
    chartLines.push({ key: 'entry', price: chartPosition.entryPrice, color: long ? '#10b981' : '#ef4444', text: `${chartPosition.side} ${fmtPx(chartPosition.size)} entry` });
    if (chartPosition.liqPrice > 0) chartLines.push({ key: 'liq', price: chartPosition.liqPrice, color: '#f59e0b', dashed: true, text: 'Liquidation' });
  }
  for (const o of openOrders.filter(o => o.symbol === activePair.symbol)) {
    if (o.type === 'TPSL') {
      if (o.tpPrice) chartLines.push({ key: `tp-${o.id}`, price: o.tpPrice, color: '#10b981', dashed: true, text: 'Take profit' });
      if (o.slPrice) chartLines.push({ key: `sl-${o.id}`, price: o.slPrice, color: '#ef4444', dashed: true, text: 'Stop loss' });
    } else if (o.price > 0) {
      chartLines.push({ key: `ord-${o.id}`, price: o.price, color: o.side === 'BUY' ? '#10b981' : '#ef4444', dashed: true, text: `${o.type === 'LIMIT' ? 'Limit' : 'Order'} ${o.side === 'BUY' ? 'buy' : 'sell'} ${fmtPx(o.amount)}` });
    }
  }
  const chartMarkers: ChartMarker[] = ext.fills
    .filter(f => f.market === activePair.symbol && f.price > 0)
    .slice(0, 60)
    .map(f => ({ key: f.key, time: Math.floor(f.time / 1000), price: f.price, side: f.side === 'BUY' ? 'buy' as const : 'sell' as const, text: `${f.side === 'BUY' ? 'Buy' : 'Sell'} ${fmtPx(f.qty)}` }));

  // ---- Focus mode and draggable TP/SL on the chart ----
  const activePos = positions.find((p: any) => p.symbol === activePair.symbol);

  React.useEffect(() => {
    // The chart fills its box on its own, but only after the window reports a new size.
    const t = setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
    if (chartFocus) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setChartFocus(false); };
      window.addEventListener('keydown', onKey);
      return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
    }
    return () => clearTimeout(t);
  }, [chartFocus]);

  React.useEffect(() => {
    // Close the editor if the market changes or the position is gone.
    if (draftOn && !activePos) { setDraftOn(false); setDraftTp(undefined); setDraftSl(undefined); }
  }, [draftOn, activePos]);

  const startDraft = () => {
    if (!activePos) return;
    const ref = activePos.markPrice > 0 ? activePos.markPrice : activePair.lastPrice;
    const long = activePos.side === 'LONG';
    const d = ref >= 1000 ? 1 : ref >= 1 ? 3 : 6;
    setDraftTp(Number((ref * (long ? 1.02 : 0.98)).toFixed(d)));
    setDraftSl(Number((ref * (long ? 0.99 : 1.01)).toFixed(d)));
    setDraftOn(true);
  };
  const draftPnl = (px: number | undefined) =>
    px && activePos ? (activePos.side === 'LONG' ? px - activePos.entryPrice : activePos.entryPrice - px) * activePos.size : null;
  const confirmDraft = async () => {
    if (!activePos) return;
    if (!draftTp && !draftSl) { addNotification('error', 'TP/SL', 'Set a take profit or a stop loss.'); return; }
    addNotification('info', 'Confirm in wallet', 'Sign the request in your wallet to continue.');
    const res = await ext.setPositionExits(activePos.id, { takeProfit: draftTp, stopLoss: draftSl });
    addNotification(res.success ? 'success' : 'error', res.success ? 'TP/SL set' : 'TP/SL failed', res.message);
    if (res.success) { setDraftOn(false); setDraftTp(undefined); setDraftSl(undefined); }
  };

  return (
    <main className="w-full mx-auto flex flex-col pt-1 min-h-screen bg-slate-50 dark:bg-[#0a1626] text-slate-900 dark:text-white">
      {/* --- TICKER TAPE (Aster Style) --- */}
      <div className="bg-white dark:bg-[#12233a] shrink-0 flex items-center overflow-x-auto no-scrollbar h-[36px] px-4 gap-4 text-[11px] font-semibold z-10">
        
        {[...markets.filter(m => favs.includes(m.symbol)), ...markets.filter(m => !favs.includes(m.symbol))].slice(0, 30).map((m, idx, arr) => {
          const isUp = m.change24h >= 0;
          const isActive = activePair.symbol === m.symbol;
          const displaySymbol = m.symbol;
          
          return (
            <div key={m.symbol} className="flex items-center gap-4">
              <div 
                className={`flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${isActive ? 'text-slate-900 dark:text-white font-bold' : 'text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white'}`} 
                onClick={() => setActivePairBySymbol(m.symbol)}
              >
                <span>{favs.includes(m.symbol) ? '★ ' : ''}{displaySymbol}</span>
                <span className={isUp ? 'text-[#10b981]' : 'text-[#ef4444]'}>
                  {m.lastPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 5 })}
                </span>
              </div>
              
            </div>
          );
        })}
      </div>

      {/* --- TOP HEADER (Binance Style) --- */}
      <div className="bg-white dark:bg-[#12233a] flex items-center justify-between px-3 sm:px-4 py-2 shrink-0 z-10">
        <div className="flex items-center gap-3 sm:gap-6 min-w-0 w-full">
          {/* Market Dropdown Toggle */}
          <div className="relative" ref={marketMenuRef}>
            <button 
              onClick={() => setShowMarketDropdown(!showMarketDropdown)}
              className="flex items-center gap-2 text-xl font-black text-slate-900 dark:text-white hover:text-[#e5c07b] transition-colors"
              >
                <div className="flex items-center gap-1">
                  
                  {activePair.symbol}
                  
                </div>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg>
            </button>
            <button
              type="button"
              aria-label={isFav(activePair.symbol) ? 'Remove from favourites' : 'Add to favourites'}
              onClick={() => toggleFav(activePair.symbol)}
              className="absolute left-full ml-2 top-1.5 text-slate-400 hover:text-[#e5c07b] transition-colors"
            ><Star size={18} className={isFav(activePair.symbol) ? 'fill-[#e5c07b] text-[#e5c07b]' : ''} /></button>
            <div className="text-[10px] text-slate-500 dark:text-[#94a3b8] mt-0.5">{activePair.name}</div>
            
            {/* Dropdown Menu */}
            {showMarketDropdown && (
              <div className="absolute top-full left-0 mt-2 w-[350px] bg-slate-100 dark:bg-[#18293f] border border-slate-200 dark:border-[#22344c] rounded-lg shadow-2xl z-50 overflow-hidden">
                <div className="p-2 border-b border-slate-200 dark:border-[#22344c]">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2 text-slate-500 dark:text-[#94a3b8]" size={14} />
                    <input
                      type="text"
                      placeholder="Search..."
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] rounded focus:border-[#e5c07b] text-xs text-slate-900 dark:text-white outline-none"
                    />
                  </div>
                  <div className="flex gap-1 mt-2">
                    {(['Favourites', 'All', 'Crypto', 'Stocks', 'Commodities', 'Forex'] as const).map(cat => (
                      <button
                        key={cat}
                        onClick={() => setCategoryFilter(cat)}
                        className={`flex-1 py-1 text-[10px] font-bold rounded ${
                          categoryFilter === cat ? 'bg-[#e5c07b]/20 text-[#e5c07b]' : 'text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-[#1f2f44]'
                        }`}
                      >{cat}</button>
                    ))}
                  </div>
                </div>
                <div className="max-h-[300px] overflow-y-auto">
                  {filteredPairs.map(m => (
                    <div
                      key={m.symbol}
                      onClick={async () => { setActivePairBySymbol(m.symbol); setShowMarketDropdown(false); }}
                      className="flex items-center justify-between p-2 hover:bg-slate-200 dark:hover:bg-[#1f2f44] cursor-pointer border-b border-slate-200 dark:border-[#22344c]/50"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          aria-label={isFav(m.symbol) ? 'Remove from favourites' : 'Add to favourites'}
                          onClick={(e) => { e.stopPropagation(); toggleFav(m.symbol); }}
                          className="shrink-0 text-slate-400 hover:text-[#e5c07b] transition-colors"
                        ><Star size={14} className={isFav(m.symbol) ? 'fill-[#e5c07b] text-[#e5c07b]' : ''} /></button>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white">{m.symbol}</div>
                          <div className="text-[10px] text-slate-500 dark:text-[#94a3b8] truncate">{m.name}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs number-mono text-slate-900 dark:text-white">{m.lastPrice.toLocaleString()}</div>
                        <div className={`text-[10px] font-bold ${m.change24h >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                          {m.change24h >= 0 ? '+' : ''}{m.change24h}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          <div className="hidden sm:block h-8 w-px bg-slate-200 dark:bg-[#1f2f44]" />
          
          <div className="flex gap-5 sm:gap-8 overflow-x-auto no-scrollbar min-w-0">
            <div className="shrink-0">
              <div className={`text-xl font-black number-mono ${activePair.change24h >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                {activePair.lastPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
              <div className={`text-[11px] font-bold ${activePair.change24h >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                {activePair.change24h >= 0 ? '+' : ''}{activePair.change24h}%
              </div>
            </div>
            {[
              { label: 'Mark Price', value: (activePair.markPrice ?? activePair.lastPrice).toLocaleString(undefined, { minimumFractionDigits: 2 }) },
              { label: 'Index Price', value: (activePair.indexPrice ?? activePair.lastPrice).toLocaleString(undefined, { minimumFractionDigits: 2 }) },
              { label: '24h Vol',  value: `$${(activePair.volume24h / 1e6).toFixed(2)}M` },
              { label: 'Open Interest', value: `$${(activePair.openInterest / 1e6).toFixed(2)}M` },
              { label: 'Funding (1h) / Countdown', value: `${(activePair.fundingRate * 100).toFixed(4)}%`, extra: <FundingCountdown target={activePair.nextFundingTime} />, color: 'text-[#e5c07b]' },
            ].map((stat: any) => (
              <div key={stat.label} className="shrink-0">
                <div className="flex items-center gap-1.5">
                  <div className={`text-sm number-mono font-semibold ${stat.color || 'text-slate-900 dark:text-white'}`}>{stat.value}</div>
                  {stat.extra && <div className="text-[10px] bg-[#e5c07b]/10 text-[#e5c07b] px-1.5 py-0.5 rounded number-mono font-bold">{stat.extra}</div>}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-[#94a3b8] uppercase">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* --- MAIN 3-PANEL GRID --- */}
      {/* Phones and tablets show one panel at a time */}
      <div className="lg:hidden grid grid-cols-3 gap-1 px-2 py-1.5 bg-white dark:bg-[#12233a] border-y border-slate-200 dark:border-[#22344c] sticky top-[53px] z-20">
        {([['chart', 'Chart'], ['book', 'Order book'], ['trade', 'Trade']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobilePane(id)}
            className={`py-2 rounded-md text-xs font-bold transition-colors ${mobilePane === id ? 'bg-[#e5c07b] text-slate-900' : 'bg-slate-100 dark:bg-[#18293f] text-slate-500 dark:text-[#94a3b8]'}`}
          >{label}</button>
        ))}
      </div>
      <div className="flex flex-col lg:flex-row w-full gap-1 lg:h-[calc(100vh-120px)] shrink-0">
        
        {/* LEFT COLUMN: Chart + Positions */}
        <div className={`${mobilePane === 'chart' ? 'flex' : 'hidden'} lg:flex w-full lg:flex-[3.5] flex-col gap-1 min-w-0`}>
          {/* Chart Section */}
          <div className={chartFocus
            ? 'fixed inset-0 z-[60] bg-white dark:bg-[#0d1b2f] flex flex-col'
            : 'flex-1 bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] min-h-[400px] flex flex-col'}>
            <div className="flex items-center gap-2 p-2 border-b border-slate-200 dark:border-[#22344c] flex-wrap">
              {chartFocus && (
                <div className="flex items-center gap-2 pr-2">
                  <span className="text-sm font-black text-slate-900 dark:text-white">{activePair.symbol}</span>
                  <span className={`text-sm font-black number-mono ${activePair.change24h >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                    {activePair.lastPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className={`text-[11px] font-bold ${activePair.change24h >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                    {activePair.change24h >= 0 ? '+' : ''}{activePair.change24h}%
                  </span>
                </div>
              )}
              <div className="flex items-center gap-4 text-xs font-bold px-2">
                <button className="text-[#e5c07b] border-b-2 border-[#e5c07b] pb-1">Chart</button>
              </div>
              <div className="h-4 w-px bg-slate-200 dark:bg-[#1f2f44]" />
              <div className="flex items-center gap-1">
                {['1m', '5m', '15m', '1h', '4h', '1D'].map(tf => (
                  <button
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                      timeframe === tf ? 'bg-slate-200 dark:bg-[#1f2f44] text-slate-900 dark:text-white' : 'text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:text-white'
                    }`}
                  >{tf}</button>
                ))}
              </div>
              <div className="flex-1" />
              {activePos && !draftOn && (
                <button
                  type="button"
                  onClick={startDraft}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#e5c07b]/15 text-[#e5c07b] border border-[#e5c07b]/40 hover:bg-[#e5c07b]/25 transition-colors"
                ><Target size={13} /> TP/SL on chart</button>
              )}
              <button
                type="button"
                aria-label={isFav(activePair.symbol) ? 'Remove from favourites' : 'Add to favourites'}
                title={isFav(activePair.symbol) ? 'Remove from favourites' : 'Add to favourites'}
                onClick={() => toggleFav(activePair.symbol)}
                className="p-1.5 rounded-md text-slate-400 hover:text-[#e5c07b] hover:bg-slate-100 dark:hover:bg-[#1f2f44] transition-colors"
              ><Star size={15} className={isFav(activePair.symbol) ? 'fill-[#e5c07b] text-[#e5c07b]' : ''} /></button>
              <button
                type="button"
                aria-label={chartFocus ? 'Exit full screen chart' : 'Full screen chart'}
                title={chartFocus ? 'Exit full screen (Esc)' : 'Full screen chart'}
                onClick={() => setChartFocus(v => !v)}
                className="p-1.5 rounded-md text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1f2f44] transition-colors"
              >{chartFocus ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
            </div>
            {draftOn && activePos && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 border-b border-[#e5c07b]/30 bg-[#e5c07b]/5">
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#e5c07b]"><Target size={13} /> Drag the green and red lines, or type a price</span>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#10b981]">
                  Take profit
                  <input type="number" value={draftTp ?? ''} onChange={e => setDraftTp(e.target.value ? Number(e.target.value) : undefined)} className="w-24 px-2 py-1 rounded bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] text-xs number-mono text-slate-900 dark:text-white outline-none focus:border-[#10b981]" />
                  {draftPnl(draftTp) !== null && <span className="number-mono text-[10px]">{(draftPnl(draftTp) as number) >= 0 ? '+' : ''}${(draftPnl(draftTp) as number).toFixed(2)}</span>}
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#ef4444]">
                  Stop loss
                  <input type="number" value={draftSl ?? ''} onChange={e => setDraftSl(e.target.value ? Number(e.target.value) : undefined)} className="w-24 px-2 py-1 rounded bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] text-xs number-mono text-slate-900 dark:text-white outline-none focus:border-[#ef4444]" />
                  {draftPnl(draftSl) !== null && <span className="number-mono text-[10px]">{(draftPnl(draftSl) as number) >= 0 ? '+' : ''}${(draftPnl(draftSl) as number).toFixed(2)}</span>}
                </label>
                <div className="flex items-center gap-2 ml-auto">
                  <button type="button" onClick={() => { setDraftOn(false); setDraftTp(undefined); setDraftSl(undefined); }} className="px-3 py-1 rounded-md text-[11px] font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#22344c] hover:bg-slate-100 dark:hover:bg-[#1f2f44]">Cancel</button>
                  <button type="button" disabled={ext.busy} onClick={confirmDraft} className="px-3 py-1 rounded-md text-[11px] font-bold text-slate-900 bg-[#e5c07b] hover:bg-[#d4ae6a] disabled:opacity-60 transition-colors">{ext.busy ? 'Working...' : 'Confirm TP/SL'}</button>
                </div>
              </div>
            )}
            <div className="flex-1 w-full h-full relative" id="tv_chart_container">
              <TradingViewChart
                symbol={activePair.symbol}
                timeframe={timeframe}
                lines={chartLines}
                markers={chartMarkers}
                markPrice={activePair.markPrice}
                indexPrice={activePair.indexPrice}
                draft={
                  draftOn && activePos
                    ? { tp: draftTp, sl: draftSl, onChange: (n) => { if (n.tp !== undefined) setDraftTp(n.tp); if (n.sl !== undefined) setDraftSl(n.sl); } }
                    : exitsOpen
                      ? {
                          tp: parseFloat(entryTp) > 0 ? parseFloat(entryTp) : undefined,
                          sl: parseFloat(entrySl) > 0 ? parseFloat(entrySl) : undefined,
                          onChange: (n) => {
                            entryTouched.current = true;
                            if (n.tp !== undefined) setEntryTp(entryPx(n.tp));
                            if (n.sl !== undefined) setEntrySl(entryPx(n.sl));
                          },
                        }
                      : undefined
                }
              />
            </div>
          </div>
        </div>

        {/* MIDDLE COLUMN: real order book and recent trades from Extended */}
        <div className={`${mobilePane === 'book' ? 'flex' : 'hidden'} lg:flex w-full lg:w-[280px] min-h-[460px] lg:min-h-0 bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] flex-col shrink-0`}>
          <div className="flex items-center gap-4 px-3 pt-2 border-b border-slate-200 dark:border-[#22344c]">
            <button onClick={() => setActiveOrderbookTab('OrderBook')} className={`text-xs font-semibold border-b-2 py-1 transition-colors ${activeOrderbookTab === 'OrderBook' ? 'border-[#e5c07b] text-[#e5c07b]' : 'border-transparent text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:text-white'}`}>Order Book</button>
            <button onClick={() => setActiveOrderbookTab('RecentTrades')} className={`text-xs font-semibold border-b-2 py-1 transition-colors ${activeOrderbookTab === 'RecentTrades' ? 'border-[#e5c07b] text-[#e5c07b]' : 'border-transparent text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:text-white'}`}>Recent Trades</button>
          </div>
          {activeOrderbookTab === 'OrderBook' ? (
            <>
              <div className="grid grid-cols-3 text-[10px] font-bold text-slate-500 dark:text-[#94a3b8] px-3 py-2 uppercase">
                <span>Price</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Total</span>
              </div>
              {!depth ? (
                <div className="flex-1 flex items-center justify-center text-[11px] text-slate-500 dark:text-[#94a3b8] px-4 text-center">
                  {depthFailed ? 'Order book is unavailable right now.' : 'Loading the order book...'}
                </div>
              ) : (
                <div className="flex-1 overflow-hidden flex flex-col relative text-[11px] number-mono">
                  <div className="flex-1 flex flex-col-reverse overflow-hidden px-1">
                    {askRows.map(r => (
                      <div key={`ask-${r.price}`} className="grid grid-cols-3 px-2 py-0.5 relative hover:bg-slate-200 dark:hover:bg-[#1f2f44]">
                        <div className="absolute top-0 right-0 h-full bg-[#ef4444]/10" style={{ width: `${(r.total / depthMax) * 100}%` }} />
                        <span className="text-[#ef4444] relative z-10">{r.price}</span>
                        <span className="text-slate-900 dark:text-white text-right relative z-10">{fmtQty(r.qty)}</span>
                        <span className="text-slate-500 dark:text-[#94a3b8] text-right relative z-10">{fmtQty(r.total)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 py-2 px-3 my-1 bg-slate-200 dark:bg-[#1f2f44]/50 border-y border-slate-200 dark:border-[#22344c]">
                    <span className={`text-lg font-black ${activePair.change24h >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                      {activePair.lastPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                    {spread !== null && <span className="text-[10px] text-slate-500 dark:text-[#94a3b8]">Spread {spread}</span>}
                  </div>
                  <div className="flex-1 overflow-hidden px-1">
                    {bidRows.map(r => (
                      <div key={`bid-${r.price}`} className="grid grid-cols-3 px-2 py-0.5 relative hover:bg-slate-200 dark:hover:bg-[#1f2f44]">
                        <div className="absolute top-0 right-0 h-full bg-[#10b981]/10" style={{ width: `${(r.total / depthMax) * 100}%` }} />
                        <span className="text-[#10b981] relative z-10">{r.price}</span>
                        <span className="text-slate-900 dark:text-white text-right relative z-10">{fmtQty(r.qty)}</span>
                        <span className="text-slate-500 dark:text-[#94a3b8] text-right relative z-10">{fmtQty(r.total)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 text-[10px] font-bold text-slate-500 dark:text-[#94a3b8] px-3 py-2 uppercase">
                <span>Price</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Time</span>
              </div>
              <div className="flex-1 overflow-y-auto px-1 text-[11px] number-mono">
                {!depth ? (
                  <div className="h-full flex items-center justify-center text-[11px] text-slate-500 dark:text-[#94a3b8] px-4 text-center">
                    {depthFailed ? 'Trades are unavailable right now.' : 'Loading trades...'}
                  </div>
                ) : depth.trades.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-[11px] text-slate-500 dark:text-[#94a3b8] px-4 text-center">No recent trades.</div>
                ) : (
                  depth.trades.map(t => (
                    <div key={t.id} className="grid grid-cols-3 px-2 py-0.5">
                      <span className={t.side === 'BUY' ? 'text-[#10b981]' : 'text-[#ef4444]'}>{t.price}</span>
                      <span className="text-slate-900 dark:text-white text-right">{fmtQty(Number(t.qty))}</span>
                      <span className="text-slate-500 dark:text-[#94a3b8] text-right">{new Date(t.time).toLocaleTimeString([], { hour12: false })}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        {/* RIGHT COLUMN: Order Entry */}
        <div className={`${mobilePane === 'trade' ? 'flex' : 'hidden'} lg:flex w-full lg:w-[320px] bg-white dark:bg-[#12233a] lg:border-l border-slate-200 dark:border-[#22344c] flex-col lg:overflow-y-auto shrink-0 p-3`}>
          
          {/* Top Tabs */}
          <div className="flex justify-between items-center border-b border-slate-200 dark:border-[#22344c] mb-3 pb-0">
            <div className="flex gap-4">
              {(['Market', 'Limit', 'Stop Limit'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setOrderType(t as any)}
                  className={`pb-2 text-xs font-bold border-b-2 transition-all ${
                    orderType === t ? 'border-[#e5c07b] text-slate-900 dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >{t}</button>
              ))}
            </div>
          </div>

          {ext.progress && (
            <div className="mb-3 rounded-lg border border-[#e5c07b]/30 bg-[#e5c07b]/10 px-3 py-2 text-[11px] font-semibold text-[#e5c07b]">
              Step {ext.progress.step} of {ext.progress.total}: {ext.progress.label}
            </div>
          )}
          {regionBlocked && (
            <div className="mb-3 rounded-lg border border-[#ef4444]/30 bg-[#ef4444]/10 px-3 py-2 text-[11px] font-semibold text-[#ef4444]">
              Trading through Extended is not available in your region.
            </div>
          )}

          {/* Avbl Balance & 1CT */}
          <div className="flex justify-between items-center text-xs font-semibold mb-3 px-1">
            <div className="flex items-center gap-3">
              <span className="text-slate-500">Avbl <span className="text-slate-900 dark:text-white">{hlBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })} USDC</span></span>
              {walletConnected && !ext.hasSession && (
                <button
                  disabled={ext.busy}
                  onClick={async () => {
                    try {
                      addNotification('info', 'One-time setup', 'You will see up to 3 quick wallet signatures. They cost no gas and no funds move.');
                      await ext.connect();
                      await ext.refresh();
                      addNotification('success', 'Trading unlocked', 'Your Extended balance and positions are now loaded.');
                    } catch (e) {
                      addNotification('error', 'Unlock failed', e instanceof Error ? e.message : 'Could not unlock trading.');
                    }
                  }}
                  className="px-2 py-0.5 rounded bg-[#e5c07b] text-slate-900 text-[10px] font-bold hover:bg-[#d4ae6a] disabled:opacity-50"
                >
                  {ext.progress ? `Step ${ext.progress.step}/${ext.progress.total}` : ext.busy ? 'Unlocking...' : 'Unlock'}
                </button>
              )}
              
              
            </div>
            <div className="flex items-center gap-2">
                <button className="text-[#e5c07b] hover:text-slate-900 dark:hover:text-white transition-colors" title="Deposit" onClick={async () => { setMarginAction('deposit'); setMarginAmount(''); setDepositQuote(null); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/></svg></button>
                <button className="text-[#e5c07b] hover:text-slate-900 dark:hover:text-white transition-colors" title="Withdraw" onClick={async () => { setMarginAction('withdraw'); setMarginAmount(''); setDepositQuote(null); }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M8 12h8"/></svg></button>
              </div>
          </div>

          {/* Margin mode and leverage */}
          <div className="grid grid-cols-2 gap-2 mb-4">
            <div
              title="Extended uses cross margin: your whole balance backs all of your positions."
              className="h-9 flex items-center justify-center gap-1.5 bg-slate-100 dark:bg-[#18293f] border border-slate-200 dark:border-[#22344c] rounded-md text-[11px] font-bold tracking-wide text-slate-700 dark:text-slate-300 uppercase select-none"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 12h16M12 4v16" /></svg>
              Cross
            </div>
            <div className="relative" ref={leverageMenuRef}>
              <button
                onClick={() => setShowLeverageDropdown(!showLeverageDropdown)}
                aria-haspopup="true"
                aria-expanded={showLeverageDropdown}
                className="w-full h-9 flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#18293f] dark:hover:bg-[#1f2f44] border border-slate-200 dark:border-[#22344c] hover:border-[#e5c07b]/60 rounded-md text-[11px] font-bold text-slate-700 dark:text-slate-300 transition-colors"
              >
                {leverage}x
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`transition-transform ${showLeverageDropdown ? 'rotate-180' : ''}`}><path d="m6 9 6 6 6-6" /></svg>
              </button>
              {showLeverageDropdown && (
                <div className="absolute top-full right-0 mt-1 w-[200px] bg-slate-100 dark:bg-[#18293f] border border-slate-200 dark:border-[#22344c] rounded-lg shadow-2xl z-[100] p-4">
                  <div className="flex justify-between text-xs font-bold mb-3 text-white">
                    <span>Leverage</span>
                    <span className="text-[#e5c07b]">{leverage}x</span>
                  </div>
                  <input type="range" min="1" max={maxLev} step="1" value={Math.min(leverage, maxLev)} onChange={(e) => setLeverage(parseInt(e.target.value))} className="w-full accent-[#e5c07b] mb-2" />
                  <div className="flex justify-between text-[9px] font-bold text-slate-500 dark:text-[#94a3b8] mb-3">
                    <span>1x</span>
                    <span>Max {maxLev}x</span>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-4">
                    {leveragePresets.map((x) => (
                      <button
                        key={x}
                        type="button"
                        onClick={() => setLeverage(x)}
                        className={`px-2 py-1 rounded text-[10px] font-bold border transition-colors ${leverage === x ? 'bg-[#e5c07b] text-slate-900 border-[#e5c07b]' : 'text-slate-500 dark:text-[#94a3b8] border-slate-200 dark:border-[#22344c] hover:border-[#e5c07b]/50'}`}
                      >
                        {x === maxLev && x !== 1 ? 'Max' : `${x}x`}
                      </button>
                    ))}
                  </div>
                  <button onClick={() => setShowLeverageDropdown(false)} className="w-full py-1.5 bg-[#e5c07b] text-slate-900 text-xs font-bold rounded hover:bg-[#d4ae6a]">Confirm</button>
                </div>
              )}
            </div>
          </div>
          <div className="space-y-3 mb-4">
            {orderType === 'Stop Limit' && (
              <div className="relative">
                <label className="absolute left-3 top-2 text-[10px] font-bold text-slate-500 dark:text-[#94a3b8] uppercase">Trigger</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={inputTrigger}
                  onChange={e => setInputTrigger(e.target.value)}
                  placeholder={activePair.lastPrice > 0 ? String(activePair.lastPrice) : ''}
                  className="w-full pl-[60px] pr-12 py-2 bg-slate-100 dark:bg-[#18293f] border border-slate-200 dark:border-[#22344c] rounded focus:border-[#e5c07b] text-sm text-slate-900 dark:text-white number-mono outline-none"
                />
                <span className="absolute right-3 top-2 text-xs font-bold text-slate-500 dark:text-[#94a3b8]">USDC</span>
              </div>
            )}
            <div className="relative">
              <label className="absolute left-3 top-2 text-[10px] font-bold text-slate-500 dark:text-[#94a3b8] uppercase">{orderType === 'Stop Limit' ? 'Limit' : 'Price'}</label>
              <input
                type="text"
                value={orderType === 'Market' ? 'Market' : inputPrice}
                onChange={e => orderType !== 'Market' && setInputPrice(e.target.value)}
                disabled={orderType === 'Market'}
                className={`w-full ${orderType === 'Stop Limit' ? 'pl-[60px]' : 'pl-[50px]'} pr-12 py-2 bg-slate-100 dark:bg-[#18293f] border border-slate-200 dark:border-[#22344c] rounded focus:border-[#e5c07b] text-sm text-slate-900 dark:text-white number-mono outline-none disabled:opacity-50`}
              />
              <span className="absolute right-3 top-2 text-xs font-bold text-slate-500 dark:text-[#94a3b8]">USDC</span>
            </div>
            {orderType === 'Stop Limit' && (
              <p className="text-[10px] leading-snug text-slate-500 dark:text-[#94a3b8]">
                When the market price reaches the trigger, a limit order is placed at your limit price. For a stop loss, set the limit slightly past the trigger so it fills.
              </p>
            )}

            <div className="relative">
              <label className="absolute left-3 top-2 text-[10px] font-bold text-slate-500 dark:text-[#94a3b8] uppercase">Size</label>
              <input
                type="text"
                value={inputSize}
                onChange={e => setInputSize(e.target.value)}
                className="w-full pl-[60px] pr-16 py-2 bg-slate-100 dark:bg-[#18293f] border border-slate-200 dark:border-[#22344c] rounded focus:border-[#e5c07b] text-sm text-slate-900 dark:text-white number-mono outline-none"
              />
              <span className="absolute right-3 top-2 text-xs font-bold text-slate-500 dark:text-[#94a3b8]">{activePair.symbol.split('-')[0].replace(/_24_5$/, '')}</span>
            </div>

            <div className="py-2">
               <input 
                 type="range" 
                 min="1" 
                 max="100" 
                 className="w-full accent-[#e5c07b]"
                 onChange={(e) => {
                   const pct = parseInt(e.target.value);
                   if (hlBalance <= 0) {
                     if (pct > 0) {
                       addNotification('warning', 'No balance yet', 'Add USDC to your trading account first. Tap + next to Avbl to deposit.');
                       e.target.value = "0";
                     }
                     return;
                   }
                   if (leverage > 0) {
                     // Extended reserves margin plus the maximum fee on every order, and prices a market order
                     // a little past the last price. Size the position so the whole order fits the balance.
                     const maxPos = (hlBalance * 0.98) / orderCostPerUnit(leverage, orderType === 'Market');
                     const targetPos = maxPos * (pct / 100);
                     setInputSize((Math.floor((targetPos / activePair.lastPrice) * 10000) / 10000).toString());
                   }
                 }}
               />
               <div className="flex justify-between text-[9px] text-slate-500 dark:text-[#94a3b8] mt-1 font-bold">
                 <span>0%</span>
                 <span>25%</span>
                 <span>50%</span>
                 <span>75%</span>
                 <span>100%</span>
               </div>
            </div>


          </div>

          <div className="mb-3">
            <button
              type="button"
              onClick={() => {
                if (!exitsOpen) { entryTouched.current = false; }
                setExitsOpen(!exitsOpen);
              }}
              className="flex items-center gap-2 text-[11px] font-bold text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center text-[9px] ${exitsOpen ? 'bg-[#e5c07b] border-[#e5c07b] text-slate-900' : 'border-slate-400 dark:border-[#3b4f6b]'}`}>{exitsOpen ? '✓' : ''}</span>
              Take profit / Stop loss
            </button>
            {exitsOpen && (
              <div className="mt-2 space-y-2">
                {([
                  { label: 'TP Price', value: entryTp, set: setEntryTp, tone: 'text-[#10b981]' },
                  { label: 'SL Price', value: entrySl, set: setEntrySl, tone: 'text-[#ef4444]' },
                ] as const).map((f) => {
                  const ref = orderType === 'Limit' ? parsedPrice : activePair.lastPrice;
                  const px = parseFloat(f.value);
                  const pnl = !isNaN(px) && parsedSize > 0 ? (tradeSide === 'LONG' ? px - ref : ref - px) * parsedSize : null;
                  return (
                    <div key={f.label} className="relative">
                      <label className={`absolute left-3 top-2 text-[10px] font-bold uppercase ${f.tone}`}>{f.label}</label>
                      <input
                        type="text"
                        value={f.value}
                        onChange={(e) => { entryTouched.current = true; f.set(e.target.value); }}
                        placeholder="0.00"
                        className="w-full pl-[66px] pr-24 py-2 bg-slate-100 dark:bg-[#18293f] border border-slate-200 dark:border-[#22344c] rounded focus:border-[#e5c07b] text-sm text-slate-900 dark:text-white number-mono outline-none"
                      />
                      {pnl !== null && (
                        <span className={`absolute right-3 top-2.5 text-[10px] font-bold number-mono ${pnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                          {pnl >= 0 ? '+' : '-'}${Math.abs(pnl).toFixed(2)}
                        </span>
                      )}
                    </div>
                  );
                })}
                <p className="text-[10px] text-slate-500 dark:text-[#94a3b8]">
                  Drag the green and red lines on the chart, or type the prices. They close the position this order opens. A stop loss fills as a limit order 1% past its trigger.
                </p>
              </div>
            )}
          </div>

          <div className="text-[10px] text-slate-500 dark:text-[#94a3b8] font-bold space-y-2 mb-4 bg-slate-100 dark:bg-[#18293f] p-3 rounded border border-slate-200 dark:border-[#22344c]">
            <div className="flex justify-between">
              <span>Required Margin</span>
              <span className="text-slate-900 dark:text-white number-mono">${marginRequired.toFixed(2)} USDC</span>
            </div>
            <div className="flex justify-between">
              <span>Est. Liq Price</span>
              <span className="text-[#f59e0b] number-mono">${calculatedLiqPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between">
              <span>Taker / Maker Fee</span>
              <span className="text-slate-900 dark:text-white number-mono">0.075% / 0.00%</span>
            </div>
            <div className="flex justify-between">
              <span>Est. Fee</span>
              <span className="text-slate-900 dark:text-white number-mono">${feeEstimate.toFixed(2)} USDC</span>
            </div>
          </div>

          <div className="flex gap-2">
              <button
                onClick={async () => { setTradeSide('LONG'); handlePlaceOrder('LONG'); }}
              disabled={isProcessing}
                className="flex-1 py-3 rounded text-sm font-bold bg-[#10b981] hover:bg-[#059669] text-slate-900 dark:text-white transition-colors shadow-lg shadow-[#10b981]/20 flex flex-col items-center justify-center leading-tight disabled:opacity-50"
              >
                {isProcessing && tradeSide === 'LONG' ? <Loader2 size={16} className="animate-spin" /> : <span>Buy / Long</span>}
              </button>
              <button
                onClick={async () => { setTradeSide('SHORT'); handlePlaceOrder('SHORT'); }}
                disabled={isProcessing}
                className="flex-1 py-3 rounded text-sm font-bold bg-[#ef4444] hover:bg-[#dc2626] text-slate-900 dark:text-white transition-colors shadow-lg shadow-[#ef4444]/20 flex flex-col items-center justify-center leading-tight disabled:opacity-50"
              >
                {isProcessing && tradeSide === 'SHORT' ? <Loader2 size={16} className="animate-spin" /> : <span>Sell / Short</span>}
              </button>
            </div>
        </div>
      </div>



      {/* PnL Share Modal */}
      {sharePosition && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm relative flex flex-col items-center">
            
            {/* The Downloadable Card */}
            <div 
              ref={shareCardRef}
              className="bg-slate-50 dark:bg-[#0a1626] border border-[#1f2937] rounded-3xl w-full overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.5)] relative mb-6"
            >
              {/* Premium Glow Effects */}
              <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-gradient-to-b ${sharePosition.unrealizedPnl >= 0 ? 'from-[#10b981]/15' : 'from-[#ef4444]/15'} to-transparent opacity-70 pointer-events-none`} />
              <div className="absolute -top-24 -right-24 w-48 h-48 bg-white dark:bg-[#12233a]/5 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-white dark:bg-[#12233a]/5 rounded-full blur-3xl pointer-events-none" />
              
              <div className="p-8 text-center relative z-10">
                <div className="flex items-center justify-center gap-2 mb-6 opacity-80">
                  <div className="w-6 h-6 rounded bg-gradient-to-tr from-[#34d399] to-[#059669] flex items-center justify-center shadow-lg shadow-[#10b981]/30">
                    <span className="text-slate-900 dark:text-white text-[10px] font-black">A</span>
                  </div>
                  <div className="text-[11px] font-black text-slate-900 dark:text-white tracking-[0.2em] uppercase">Arc Terminal AI</div>
                </div>
                
                <div className="flex items-center justify-center gap-2 mb-4">
                  <span className={`px-2.5 py-0.5 rounded-sm text-[10px] font-black tracking-widest ${sharePosition.side === 'LONG' ? 'bg-[#10b981] text-black shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'bg-[#ef4444] text-slate-900 dark:text-white shadow-[0_0_10px_rgba(239,68,68,0.5)]'}`}>{sharePosition.side}</span>
                  <span className="text-xl font-black text-slate-900 dark:text-white tracking-wide">{sharePosition.symbol}</span>
                  <span className="text-xs font-bold text-slate-400 dark:text-slate-500 bg-white dark:bg-[#12233a]/10 px-1.5 py-0.5 rounded">{Number(sharePosition.leverage).toLocaleString(undefined, { maximumFractionDigits: 2 })}x</span>
                </div>
                
                <div className={`text-6xl font-black number-mono mb-2 ${sharePosition.unrealizedPnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'} drop-shadow-lg tracking-tighter`}>
                  {sharePosition.unrealizedPnl >= 0 ? '+' : ''}{sharePosition.margin > 0 ? ((sharePosition.unrealizedPnl / sharePosition.margin) * 100).toFixed(2) : 0}%
                </div>
                <div className={`text-3xl font-black number-mono mb-8 ${sharePosition.unrealizedPnl >= 0 ? 'text-[#10b981]/90' : 'text-[#ef4444]/90'} drop-shadow-sm`}>
                  {sharePosition.unrealizedPnl >= 0 ? '+' : ''}${sharePosition.unrealizedPnl.toFixed(2)}
                </div>

                <div className="grid grid-cols-2 gap-4 text-left bg-[#111827]/80 backdrop-blur-md rounded-2xl p-4 border border-white/10 shadow-inner">
                  <div>
                    <div className="text-[9px] text-slate-500 dark:text-[#94a3b8] font-bold tracking-widest uppercase mb-0.5">Entry Price</div>
                    <div className="text-sm font-black text-slate-900 dark:text-white number-mono">${sharePosition.entryPrice.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-slate-500 dark:text-[#94a3b8] font-bold tracking-widest uppercase mb-0.5">Mark Price</div>
                    <div className="text-sm font-black text-slate-900 dark:text-white number-mono">${sharePosition.markPrice.toLocaleString()}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Actions (Not part of the downloaded image) */}
            <div className="w-full flex gap-3">
              <button onClick={() => setSharePosition(null)} className="flex-1 py-3 rounded-xl text-xs font-bold text-slate-900 bg-white hover:bg-slate-200 transition-colors backdrop-blur-md">Close</button>
              <button onClick={async () => {
                navigator.clipboard.writeText(`I'm ${sharePosition.side} ${sharePosition.symbol} with ${sharePosition.leverage}x leverage on Arc Terminal AI! PnL: ${sharePosition.unrealizedPnl >= 0 ? '+' : ''}${sharePosition.margin > 0 ? ((sharePosition.unrealizedPnl / sharePosition.margin) * 100).toFixed(2) : 0}%`);
                alert('Copied to clipboard!');
              }} className="flex-1 py-3 rounded-xl text-xs font-bold text-slate-900 bg-white hover:bg-slate-200 transition-colors backdrop-blur-md">Copy Text</button>
              <button onClick={handleDownloadImage} className="flex-[2] py-3 rounded-xl text-xs font-bold text-slate-900 dark:text-white bg-gradient-to-r from-[#3b82f6] to-[#e5c07b] hover:opacity-90 transition-opacity shadow-[0_0_20px_rgba(139,92,246,0.3)] border border-white/10">Download Image</button>
            </div>
            
          </div>
        </div>
      )}
      {/* TP / SL Modal */}
      {tpSlPosition && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl relative">
            <div className="p-5 border-b border-slate-100 dark:border-[#22344c] flex justify-between items-center bg-slate-50 dark:bg-[#0d1b2f]">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">Set TP / SL</h3>
              <button onClick={() => setTpSlPosition(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:text-slate-700 dark:text-slate-300 transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${tpSlPosition.side === 'LONG' ? 'bg-[#10b981]/20 text-[#10b981]' : 'bg-[#ef4444]/20 text-[#ef4444]'}`}>{tpSlPosition.side}</span>
                <span className="font-black text-slate-800 dark:text-slate-100">{tpSlPosition.symbol}</span>
                <span className="text-xs font-bold text-slate-500 dark:text-[#94a3b8]">{tpSlPosition.leverage}x</span>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-1">Take Profit Price</label>
                  <input
                    type="text"
                    placeholder="0.00"
                    value={tpPrice}
                    onChange={e => setTpPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0d1b2f] border border-slate-200 dark:border-[#22344c] focus:border-[#10b981]/50 focus:ring-2 focus:ring-[#10b981]/20 rounded-lg text-sm font-bold number-mono text-slate-900 dark:text-white outline-none transition-all"
                  />
                  {estimatedTPPnl !== null && (
                    <div className={`mt-1.5 text-[10px] font-bold ${estimatedTPPnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                      Est. PnL: {estimatedTPPnl >= 0 ? '+' : ''}${estimatedTPPnl.toFixed(2)}
                    </div>
                  )}
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-1">Stop Loss Price</label>
                  <input
                    type="text"
                    placeholder="0.00"
                    value={slPrice}
                    onChange={e => setSlPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0d1b2f] border border-slate-200 dark:border-[#22344c] focus:border-[#ef4444]/50 focus:ring-2 focus:ring-[#ef4444]/20 rounded-lg text-sm font-bold number-mono text-slate-900 dark:text-white outline-none transition-all"
                  />
                  {estimatedSLPnl !== null && (
                    <div className={`mt-1.5 text-[10px] font-bold ${estimatedSLPnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                      Est. PnL: {estimatedSLPnl >= 0 ? '+' : ''}${estimatedSLPnl.toFixed(2)}
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-[#0d1b2f] border-t border-slate-100 dark:border-[#22344c] flex gap-3">
              <button onClick={() => setTpSlPosition(null)} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] hover:bg-slate-50 dark:hover:bg-[#1f2f44] transition-colors">Cancel</button>
              <button disabled={ext.busy} onClick={async () => {
                const tp = tpPrice ? parseFloat(tpPrice) : undefined;
                const sl = slPrice ? parseFloat(slPrice) : undefined;
                if ((tp === undefined || isNaN(tp)) && (sl === undefined || isNaN(sl))) {
                  addNotification('error', 'TP/SL', 'Enter a take profit or a stop loss price.');
                  return;
                }
                addNotification('info', 'Confirm in wallet', 'Sign the request in your wallet to continue.');
                const res = await ext.setPositionExits(tpSlPosition.id, {
                  takeProfit: tp !== undefined && !isNaN(tp) ? tp : undefined,
                  stopLoss: sl !== undefined && !isNaN(sl) ? sl : undefined,
                });
                addNotification(res.success ? 'success' : 'error', res.success ? 'TP/SL set' : 'TP/SL failed', res.message);
                if (res.success) {
                  setTpPrice('');
                  setSlPrice('');
                  setTpSlPosition(null);
                }
              }} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-slate-900 dark:text-white bg-[#e5c07b] hover:bg-[#d4ae6a] transition-colors shadow-lg shadow-[#e5c07b]/30">Confirm</button>
            </div>
          </div>
        </div>
      )}

      {/* Partial Close Modal */}
      {closingPosition && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl relative">
            <div className="p-5 border-b border-slate-100 dark:border-[#22344c] flex justify-between items-center bg-slate-50 dark:bg-[#0d1b2f]">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">Close Position</h3>
              <button onClick={() => setClosingPosition(null)} className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:text-slate-700 dark:text-slate-300 transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${closingPosition.side === 'LONG' ? 'bg-[#10b981]/20 text-[#10b981]' : 'bg-[#ef4444]/20 text-[#ef4444]'}`}>{closingPosition.side}</span>
                <span className="font-black text-slate-800 dark:text-slate-100">{closingPosition.symbol}</span>
                <span className="text-xs font-bold text-slate-500 dark:text-[#94a3b8]">Total Size: {closingPosition.size}</span>
              </div>
              <div className="space-y-3"> 
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-1">Size to Close</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={closeSizeInput}
                      onChange={e => setCloseSizeInput(e.target.value)}
                      className="w-full pl-3 pr-16 py-2 bg-slate-50 dark:bg-[#0d1b2f] border border-slate-200 dark:border-[#22344c] focus:border-[#e5c07b]/50 focus:ring-2 focus:ring-[#e5c07b]/20 rounded-lg text-sm font-bold number-mono text-slate-900 dark:text-white outline-none transition-all"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                       <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold">{closingPosition.symbol.split('-')[0]}</span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {[0.25, 0.5, 0.75, 1].map(fraction => (
                    <button
                      key={fraction}
                      onClick={() => setCloseSizeInput((closingPosition.size * fraction).toFixed(4))}
                      className="flex-1 py-1.5 text-[10px] font-bold text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:text-white bg-slate-100 dark:bg-[#1f2f44] hover:bg-slate-200 rounded-md transition-colors"
                    >
                      {fraction * 100}%
                    </button>
                  ))}
                </div>
                
                {(() => {
                  const inputVal = parseFloat(closeSizeInput);
                  if (!isNaN(inputVal) && inputVal > 0) {
                     const fraction = Math.min(inputVal / closingPosition.size, 1);
                     const estPnl = closingPosition.unrealizedPnl * fraction;
                     return (
                        <div className="pt-2 text-xs font-bold text-slate-600 dark:text-slate-300 flex justify-between">
                          <span>Est. Realized PnL:</span>
                          <span className={estPnl >= 0 ? 'text-[#10b981]' : 'text-[#ef4444]'}>
                             {estPnl >= 0 ? '+' : ''}${estPnl.toFixed(2)}
                          </span>
                        </div>
                     );
                  }
                  return null;
                })()}

              </div>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-[#0d1b2f] border-t border-slate-100 dark:border-[#22344c] flex gap-3">
              <button onClick={async () => {
                const amt = parseFloat(closeSizeInput);
                if (!isNaN(amt) && amt > 0) {
                  ext.closePosition(closingPosition.id, amt).then((res) =>
                    addNotification(res.success ? 'success' : 'error', res.success ? 'Closing Position' : 'Close Failed', res.message),
                  );
                }
                setClosingPosition(null);
              }} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-slate-900 dark:text-white bg-[#ef4444] hover:bg-[#dc2626] transition-colors shadow-lg shadow-[#ef4444]/30">Confirm Close</button>
              <button onClick={() => setClosingPosition(null)} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] hover:bg-slate-50 dark:hover:bg-[#1f2f44] transition-colors">Cancel</button>
            </div>
          </div>
        </div>
      )}
    
      {/* FULL WIDTH POSITIONS (EdgeX Style) */}


          {/* Positions Section */}
          <div className="w-full shrink-0 min-h-[300px] bg-white dark:bg-[#12233a] border-t border-slate-200 dark:border-[#22344c] flex flex-col mt-1">
            <div className="flex items-center gap-4 px-4 pt-2 border-b border-slate-200 dark:border-[#22344c]">
              {[
                { id: 'Positions',     label: 'Positions',     count: positions.length },
                { id: 'OpenOrders',    label: 'Open Orders',   count: openOrders.length },
                { id: 'TradeHistory',  label: 'Trade History', count: null },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveBottomTab(tab.id as any)}
                  className={`py-2 text-xs font-semibold border-b-2 transition-all ${
                    activeBottomTab === tab.id
                      ? 'border-[#e5c07b] text-[#e5c07b]'
                      : 'border-transparent text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:text-white'
                  }`}
                >
                  {tab.label} {tab.count !== null && `(${tab.count})`}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-auto">
              {activeBottomTab === 'Positions' && (
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="sticky top-0 bg-white dark:bg-[#12233a] z-10">
                    <tr className="text-slate-500 dark:text-[#94a3b8] font-bold uppercase text-[10px]">
                      <th className="py-2 pl-4 font-medium">Market</th>
                      <th className="font-medium">Size</th>
                      <th className="font-medium">Entry Price</th>
                      <th className="font-medium">Mark Price</th>
                      <th className="font-medium">Liq. Price</th>
                      <th className="font-medium">Unrealized PnL</th>
                      <th className="font-medium text-right pr-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1f2f44]">
                    {positions.map(pos => {
                      const isGain = pos.unrealizedPnl >= 0;
                      return (
                        <tr key={pos.id} className="hover:bg-slate-200 dark:hover:bg-[#1f2f44] transition-colors">
                          <td className="py-2 pl-4">
                            <button
                              type="button"
                              onClick={() => openPairChart(pos.symbol)}
                              title={`Open the ${pos.symbol} chart`}
                              className="font-bold text-slate-900 dark:text-white hover:text-[#e5c07b] underline-offset-2 hover:underline transition-colors text-left"
                            >{pos.symbol}</button>
                            <div className={`text-[9px] font-bold ${pos.side === 'LONG' ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                              {pos.side} {Number(pos.leverage).toLocaleString(undefined, { maximumFractionDigits: 2 })}x
                            </div>
                          </td>
                          <td className="number-mono text-slate-900 dark:text-white">{pos.size}</td>
                          <td className="number-mono text-slate-700 dark:text-slate-300">${pos.entryPrice.toLocaleString()}</td>
                          <td className="number-mono text-slate-700 dark:text-slate-300">${pos.markPrice.toLocaleString()}</td>
                          <td className="number-mono text-[#f59e0b]">{pos.liqPrice > 0 ? `$${pos.liqPrice.toLocaleString()}` : '--'}</td>
                          <td className={`number-mono font-bold ${isGain ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                            {isGain ? '+' : ''}${pos.unrealizedPnl.toFixed(2)}
                          </td>
                          <td className="text-right pr-4 flex items-center justify-end gap-1 pt-2">
                            <button onClick={() => { setTpPrice(''); setSlPrice(''); setTpSlPosition(pos); }} className="px-2 py-1 text-[10px] font-bold text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-[#1f2f44] border border-slate-200 dark:border-[#22344c] rounded transition-all" title="Set TP/SL">TP/SL</button>
                            <button onClick={() => setSharePosition(pos)} className="p-1 text-[#e5c07b] hover:bg-[#e5c07b]/10 border border-[#e5c07b]/30 rounded transition-all" title="Share PnL">
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                            </button>
                            <button onClick={async () => {
                              const closed = await ext.closePosition(pos.id);
                              if (!closed.success) { addNotification('error', 'Reverse Failed', closed.message); return; }
                              const reopened = await ext.placeOrder({ symbol: pos.symbol, side: pos.side === 'LONG' ? 'SHORT' : 'LONG', type: 'MARKET', size: pos.size, leverage: pos.leverage });
                              addNotification(reopened.success ? 'success' : 'error', reopened.success ? 'Position Reversed' : 'Reverse Failed', reopened.message);
                            }} className="px-2 py-1 text-[10px] font-semibold text-[#f59e0b] hover:bg-[#f59e0b]/10 border border-[#f59e0b]/30 rounded transition-all" title="Reverse Position">Reverse</button>
                            <button onClick={async () => {
                              setClosingPosition(pos);
                              setCloseSizeInput(pos.size.toString());
                            }} className="px-2 py-1 text-[10px] font-semibold text-[#ef4444] hover:bg-[#ef4444]/10 border border-[#ef4444]/30 rounded transition-all">Close</button>
                          </td>
                        </tr>
                      );
                    })}
                    {positions.length === 0 && (
                      <tr><td colSpan={7} className="text-center text-slate-500 dark:text-[#94a3b8] py-8 text-xs">No open positions</td></tr>
                    )}
                  </tbody>
                </table>
              )}
              {activeBottomTab === 'OpenOrders' && (
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="sticky top-0 bg-white dark:bg-[#12233a] z-10">
                    <tr className="text-slate-500 dark:text-[#94a3b8] font-bold uppercase text-[10px]">
                      <th className="py-2 pl-4 font-medium">Market</th>
                      <th className="font-medium">Type</th>
                      <th className="font-medium">Price</th>
                      <th className="font-medium">Size</th>
                      <th className="font-medium text-right pr-4">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1f2f44]">
                    {openOrders.map(order => (
                      <tr key={order.id} className="hover:bg-slate-200 dark:hover:bg-[#1f2f44]/50 transition-colors">
                        <td className="py-2 pl-4">
                          <button
                            type="button"
                            onClick={() => openPairChart(order.symbol)}
                            title={`Open the ${order.symbol} chart`}
                            className="font-bold text-slate-900 dark:text-white hover:text-[#e5c07b] underline-offset-2 hover:underline transition-colors text-left"
                          >{order.symbol}</button>
                          <div className={`text-[9px] font-bold ${order.side === 'BUY' ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                            {order.type === 'TPSL' ? (order.side === 'SELL' ? 'EXIT LONG' : 'EXIT SHORT') : order.side === 'BUY' ? 'LONG' : 'SHORT'}{order.type !== 'TPSL' && order.leverage > 0 ? ` ${Number(order.leverage).toLocaleString(undefined, { maximumFractionDigits: 2 })}x` : ''}
                          </div>
                        </td>
                        <td className="text-slate-700 dark:text-slate-300">{order.type === 'TPSL' ? 'TP/SL' : order.type}</td>
                        <td className="number-mono text-slate-700 dark:text-slate-300">
                          {order.type === 'TPSL' ? (
                            <div className="flex flex-col text-[9px] leading-tight gap-0.5">
                              {order.tpPrice ? <span>TP: ${order.tpPrice.toLocaleString()}</span> : null}
                              {order.slPrice ? <span>SL: ${order.slPrice.toLocaleString()}</span> : null}
                            </div>
                          ) : (
                            <span>${order.price.toLocaleString()}</span>
                          )}
                        </td>
                        <td className="number-mono text-slate-900 dark:text-white">{order.type === 'TPSL' && !order.amount ? 'Position' : order.amount}</td>
                        <td className="text-right pr-4 py-1.5 flex items-center justify-end">
                          <button onClick={() => ext.cancelOrder(order.id).then((res) => { if (!res.success) addNotification('error', 'Cancel Failed', res.message); })} className="px-2 py-1 text-[10px] font-bold text-[#ef4444] border border-[#ef4444]/30 bg-[#ef4444]/10 rounded hover:bg-[#ef4444]/20 transition-all">Cancel</button>
                        </td>
                      </tr>
                    ))}
                    {openOrders.length === 0 && <tr><td colSpan={5} className="text-center text-slate-500 dark:text-[#94a3b8] py-8 text-xs">No open orders</td></tr>}
                  </tbody>
                </table>
              )}
              {activeBottomTab === 'TradeHistory' && (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 dark:border-[#1f2f44]">
                    <div className="flex items-center gap-1">
                      {([
                        { id: 'closed', label: 'Closed positions' },
                        { id: 'fills', label: 'Fills' },
                      ] as const).map((v) => (
                        <button
                          key={v.id}
                          onClick={() => setHistoryView(v.id)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${historyView === v.id ? 'bg-[#e5c07b] text-slate-900' : 'text-slate-500 dark:text-[#94a3b8] hover:bg-slate-100 dark:hover:bg-[#1f2f44]'}`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-4 text-[10px] font-semibold text-slate-500 dark:text-[#94a3b8]">
                      <span>Realised PnL <span className={`number-mono font-bold ${historyStats.pnl > 0 ? 'text-[#10b981]' : historyStats.pnl < 0 ? 'text-[#ef4444]' : 'text-slate-900 dark:text-white'}`}>{historyStats.pnl > 0 ? '+' : historyStats.pnl < 0 ? '-' : ''}${Math.abs(historyStats.pnl).toFixed(2)}</span></span>
                      <span>Win rate <span className="number-mono font-bold text-slate-900 dark:text-white">{historyStats.closedCount ? `${Math.round((historyStats.wins / historyStats.closedCount) * 100)}%` : '-'}</span></span>
                      <span>Fees <span className="number-mono font-bold text-slate-900 dark:text-white">${historyStats.fees.toFixed(2)}</span></span>
                    </div>
                  </div>
                  {!walletConnected || !ext.hasSession ? (
                    <div className="text-center text-slate-500 dark:text-[#94a3b8] py-8 text-xs">Click Unlock next to Avbl to load your trade history.</div>
                  ) : !ext.historyLoaded ? (
                    <div className="text-center text-slate-500 dark:text-[#94a3b8] py-8 text-xs">Loading trade history...</div>
                  ) : historyView === 'closed' ? (
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="sticky top-0 bg-white dark:bg-[#12233a] z-10">
                        <tr className="text-slate-500 dark:text-[#94a3b8] font-bold uppercase text-[10px]">
                          <th className="py-2 pl-4 font-medium">Closed</th>
                          <th className="font-medium">Market</th>
                          <th className="font-medium">Side</th>
                          <th className="font-medium">Size</th>
                          <th className="font-medium">Entry / Exit</th>
                          <th className="font-medium text-right pr-4">PnL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1f2f44]">
                        {ext.closedPositions.map((p) => (
                          <tr key={p.key} className="hover:bg-slate-200 dark:hover:bg-[#1f2f44]/50 transition-colors">
                            <td className="py-2 pl-4 text-slate-500 dark:text-[#94a3b8]">{formatHistoryTime(p.closedTime)}</td>
                            <td className="font-bold text-slate-900 dark:text-white">{p.market}</td>
                            <td className={`font-bold ${p.side === 'LONG' ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                              {p.side === 'LONG' ? 'Long' : 'Short'}{p.leverage > 0 ? ` ${p.leverage}x` : ''}
                              {p.exitType !== 'TRADE' && <span className="ml-1 px-1 rounded bg-[#ef4444]/15 text-[#ef4444] text-[9px]">{p.exitType === 'LIQUIDATION' ? 'LIQ' : 'ADL'}</span>}
                            </td>
                            <td className="number-mono text-slate-700 dark:text-slate-300">{p.size}</td>
                            <td className="number-mono text-slate-700 dark:text-slate-300">${p.openPrice.toLocaleString()} <span className="text-slate-400">→</span> ${p.exitPrice.toLocaleString()}</td>
                            <td className={`text-right pr-4 font-bold number-mono ${p.realisedPnl > 0 ? 'text-[#10b981]' : p.realisedPnl < 0 ? 'text-[#ef4444]' : 'text-slate-500 dark:text-[#94a3b8]'}`}>
                              {p.realisedPnl > 0 ? '+' : p.realisedPnl < 0 ? '-' : ''}${Math.abs(p.realisedPnl).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                        {ext.closedPositions.length === 0 && <tr><td colSpan={6} className="text-center text-slate-500 dark:text-[#94a3b8] py-8 text-xs">No closed positions yet. Close a position and it appears here with its PnL.</td></tr>}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="sticky top-0 bg-white dark:bg-[#12233a] z-10">
                        <tr className="text-slate-500 dark:text-[#94a3b8] font-bold uppercase text-[10px]">
                          <th className="py-2 pl-4 font-medium">Time</th>
                          <th className="font-medium">Market</th>
                          <th className="font-medium">Side</th>
                          <th className="font-medium">Size</th>
                          <th className="font-medium">Price</th>
                          <th className="font-medium">Value</th>
                          <th className="font-medium text-right pr-4">Fee</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1f2f44]">
                        {ext.fills.map((f) => (
                          <tr key={f.key} className="hover:bg-slate-200 dark:hover:bg-[#1f2f44]/50 transition-colors">
                            <td className="py-2 pl-4 text-slate-500 dark:text-[#94a3b8]">{formatHistoryTime(f.time)}</td>
                            <td className="font-bold text-slate-900 dark:text-white">{f.market}</td>
                            <td className={`font-bold ${f.side === 'BUY' ? 'text-[#10b981]' : 'text-[#ef4444]'}`}>
                              {f.side === 'BUY' ? 'Buy' : 'Sell'}
                              <span className="ml-1 text-[9px] font-semibold text-slate-400">{f.tradeType !== 'TRADE' ? (f.tradeType === 'LIQUIDATION' ? 'LIQ' : 'ADL') : f.isTaker ? 'Taker' : 'Maker'}</span>
                            </td>
                            <td className="number-mono text-slate-700 dark:text-slate-300">{f.qty}</td>
                            <td className="number-mono text-slate-700 dark:text-slate-300">${f.price.toLocaleString()}</td>
                            <td className="number-mono text-slate-700 dark:text-slate-300">${f.value.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                            <td className="text-right pr-4 number-mono text-slate-500 dark:text-[#94a3b8]">${f.fee.toFixed(4)}</td>
                          </tr>
                        ))}
                        {ext.fills.length === 0 && <tr><td colSpan={7} className="text-center text-slate-500 dark:text-[#94a3b8] py-8 text-xs">No fills yet. Your executed trades appear here.</td></tr>}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </div>
      {/* Margin Modal */}
      {marginAction && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl relative">
            <div className="p-5 border-b border-slate-100 dark:border-[#22344c] flex justify-between items-center bg-slate-50 dark:bg-[#0d1b2f]">
              <h3 className="font-bold text-slate-800 dark:text-slate-100">{marginAction === 'deposit' ? 'Deposit Margin' : 'Withdraw Margin'}</h3>
              <button onClick={() => { setMarginAction(null); setDepositQuote(null); }} className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:text-slate-700 dark:text-slate-300 transition-colors">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <span className="font-black text-slate-800 dark:text-slate-100">Margin Account</span>
                <span className="text-xs font-bold text-slate-500 dark:text-[#94a3b8]">Available: {(marginAction === 'deposit' ? balances.walletUSDC : ext.balance.withdrawable).toLocaleString()}</span>
              </div>
              <div className="space-y-3"> 
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-1">Amount</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={marginAmount}
                      onChange={e => { setMarginAmount(e.target.value); setDepositQuote(null); }}
                      className="w-full pl-3 pr-16 py-2 bg-slate-50 dark:bg-[#0d1b2f] border border-slate-200 dark:border-[#22344c] focus:border-[#e5c07b]/50 focus:ring-2 focus:ring-[#e5c07b]/20 rounded-lg text-sm font-bold number-mono text-slate-900 dark:text-white outline-none transition-all"
                    />
                    <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      <button onClick={() => setMarginAmount((marginAction === 'deposit' ? balances.walletUSDC : ext.balance.withdrawable).toString())} className="px-2 py-1 bg-[#22344c] text-[#e5c07b] rounded text-[10px] font-bold">MAX</button>
                    </div>
                  </div>
                </div>
                {depositQuote && (
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#18293f] border border-slate-200 dark:border-[#22344c] rounded-lg p-3">
                    {marginAction === 'deposit'
                      ? `Bridge fee: ${depositQuote.fee} USDC. You send ${depositQuote.amount} USDC from Arc to your Extended account. It usually arrives within about a minute.`
                      : `Bridge fee: ${depositQuote.fee} USDC. You withdraw ${depositQuote.amount} USDC from Extended to your Arc wallet. It usually arrives within about 5 minutes.`}
                  </div>
                )}
              </div>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-[#0d1b2f] border-t border-slate-100 dark:border-[#22344c] flex gap-3">
              <button onClick={() => { setMarginAction(null); setDepositQuote(null); }} className="flex-1 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#12233a] border border-slate-200 dark:border-[#22344c] hover:bg-slate-50 dark:hover:bg-[#1f2f44] transition-colors">Cancel</button>
                                            <button 
                onClick={async () => {
                  const isDeposit = marginAction === 'deposit';
                  // One click: use the fee preview if it is still fresh, otherwise get a new quote, then send.
                  let quote = depositQuote && Date.now() - quoteAtRef.current < 90_000 ? depositQuote : null;
                  if (!quote) {
                    const r = isDeposit
                      ? await ext.quoteDeposit(marginAmount.trim())
                      : await ext.quoteWithdraw(marginAmount.trim());
                    if (!r.quote) {
                      addNotification('error', isDeposit ? 'Deposit' : 'Withdraw', r.message);
                      return;
                    }
                    quote = r.quote;
                  }
                  const res = isDeposit ? await ext.deposit(quote) : await ext.withdraw(quote);
                  addNotification(
                    res.success ? 'success' : 'error',
                    res.success ? (isDeposit ? 'Deposit Sent' : 'Withdrawal Requested') : (isDeposit ? 'Deposit Failed' : 'Withdrawal Failed'),
                    res.message,
                  );
                  setDepositQuote(null);
                  if (res.success) setMarginAction(null);
                }} 
                disabled={isProcessing}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold text-slate-900 bg-[#e5c07b] hover:bg-[#d4ae6a] transition-colors shadow-lg shadow-[#e5c07b]/30 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                {isProcessing ? <Loader2 size={16} className="animate-spin" /> : marginAction === 'deposit' ? 'Deposit' : 'Withdraw'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
