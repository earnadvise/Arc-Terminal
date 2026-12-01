'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAppState } from '@/context/useAppState';
import {
  Sparkles, ShieldCheck, Zap, ArrowRight, TrendingUp, TrendingDown,
  ArrowLeftRight, Coins, Lock, Wallet, Bot, Layers
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

const WATCHLIST = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE'];
const TICKER = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'BNB', 'LINK', 'AVAX', 'ARB', 'SUI', 'AAVE', 'LTC'];

const formatPrice = (n: number) =>
  n >= 100
    ? n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 });

// Flashes green or red for a moment whenever the real price ticks.
function LivePrice({ value }: { value: number }) {
  const prev = useRef(value);
  const [dir, setDir] = useState<'up' | 'down' | null>(null);
  useEffect(() => {
    if (value === prev.current) return;
    setDir(value > prev.current ? 'up' : 'down');
    prev.current = value;
    const t = setTimeout(() => setDir(null), 700);
    return () => clearTimeout(t);
  }, [value]);
  return (
    <span className={`transition-colors duration-500 ${dir === 'up' ? 'text-[#10b981]' : dir === 'down' ? 'text-red-500' : ''}`}>
      ${formatPrice(value)}
    </span>
  );
}

export default function LandingView() {
  const { setActiveTab, markets, setActivePairBySymbol } = useAppState();
  const reduceMotion = useReducedMotion();

  const tickerItems = TICKER
    .map(base => markets?.find(m => m.symbol.split('-')[0] === base))
    .filter((m): m is NonNullable<typeof m> => !!m && m.lastPrice > 0);

  const watch = WATCHLIST
    .map(base => markets?.find(m => m.symbol.split('-')[0] === base))
    .filter((m): m is NonNullable<typeof m> => !!m && m.lastPrice > 0);

  const products = [
    {
      tab: 'Perpetuals',
      title: 'Perpetuals',
      desc: 'Go long or short with up to 50x on the biggest markets. Take profit and stop loss, live PnL, and trade history.',
      icon: <TrendingUp size={22} className="text-[#10b981]" />,
      tag: 'Powered by Extended',
    },
    {
      tab: 'Swap',
      title: 'Swap',
      desc: 'Swap USDC, EURC, cirBTC and dozens more tokens on Arc through Circle App Kit and LI.FI.',
      icon: <ArrowLeftRight size={22} className="text-[#3b82f6]" />,
      tag: 'Best route',
    },
    {
      tab: 'Bridge',
      title: 'Bridge',
      desc: 'Move USDC between Arc and six other chains with CCTP fast transfers. No gas needed on the other side.',
      icon: <Layers size={22} className="text-[#8b5cf6]" />,
      tag: 'Seconds, not minutes',
    },
    {
      tab: 'Earn',
      title: 'Earn',
      desc: 'Put idle USDC to work in live vaults on Arc, and withdraw whenever you like.',
      icon: <Coins size={22} className="text-amber-500" />,
      tag: 'Circle Earn',
    },
    {
      tab: 'SafePay',
      title: 'SafePay',
      desc: 'Send USDC into an onchain escrow that the receiver claims, or that you can cancel before it is final.',
      icon: <Lock size={22} className="text-pink-500" />,
      tag: 'Escrow',
    },
    {
      tab: 'Agents',
      title: 'Arc AI',
      desc: 'Ask for your balances, open positions and prices, or run a swap by typing a command.',
      icon: <Bot size={22} className="text-cyan-500" />,
      tag: 'Assistant',
    },
  ];

  const facts = [
    { icon: <ShieldCheck size={18} className="text-[#10b981]" />, title: 'Self-custodial', text: 'Your wallet signs everything. We hold no funds.' },
    { icon: <Wallet size={18} className="text-[#3b82f6]" />, title: 'USDC native', text: 'USDC pays gas and backs your trades on Arc.' },
    { icon: <Zap size={18} className="text-amber-500" />, title: 'Fast bridging', text: 'CCTP fast transfers, about 8 to 20 seconds.' },
    { icon: <TrendingUp size={18} className="text-[#8b5cf6]" />, title: 'Up to 50x', text: 'On the largest perpetual markets.' },
  ];

  const steps = [
    { n: '1', title: 'Connect your wallet', text: 'Use the wallet you already have. Arc Mainnet is added for you.' },
    { n: '2', title: 'Bring in USDC', text: 'Deposit from Arc, or bridge USDC in from another chain in seconds.' },
    { n: '3', title: 'Trade, swap or earn', text: 'Open a position, swap a token, or park USDC in a vault. All from one screen.' },
  ];

  return (
    <div className="flex-1 bg-white dark:bg-[#09090c] relative overflow-hidden flex flex-col py-12 px-4 sm:px-6 lg:px-8">

      {/* Decorative glow, dark mode only */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-[#8b5cf6]/20 blur-[120px] rounded-full pointer-events-none hidden dark:block" />
      <div className="absolute top-1/3 right-0 w-96 h-96 bg-[#3b82f6]/20 blur-[120px] rounded-full pointer-events-none hidden dark:block" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#f1f5f9_1px,transparent_1px),linear-gradient(to_bottom,#f1f5f9_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,#000_60%,transparent_100%)] pointer-events-none" />

      <div className="max-w-[1280px] mx-auto w-full z-10">

        {/* HERO */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center pt-4 lg:pt-10">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
            className="lg:col-span-7 space-y-7 text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-100 dark:bg-[#13131a] border border-slate-200 dark:border-[#1f1f2e] text-xs font-bold text-slate-600 dark:text-slate-300">
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10b981]"></span>
              </span>
              Arc Mainnet Live
            </div>

            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-black text-slate-900 dark:text-white tracking-tight leading-[1.04] text-balance">
              Trade perps on{' '}
              <motion.span
                animate={reduceMotion ? undefined : { backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
                transition={{ duration: 7, repeat: Infinity, ease: 'linear' }}
                className="bg-gradient-to-r from-[#3b82f6] via-[#8b5cf6] to-[#e5c07b] bg-[length:200%_auto] bg-clip-text text-transparent"
              >
                Arc
              </motion.span>
              .<br className="hidden sm:block" />
              Settle in USDC.
            </h1>

            <p className="text-slate-500 dark:text-[#8a8a9e] text-lg sm:text-xl max-w-2xl mx-auto lg:mx-0 leading-relaxed text-pretty">
              Trade perpetuals, swap, bridge and earn with USDC. USDC pays the gas, your wallet signs everything, and your funds stay yours.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2">
              <button
                onClick={() => setActiveTab('Perpetuals')}
                className="group w-full sm:w-auto min-h-[52px] flex items-center justify-center gap-2 px-8 py-4 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-[#0c0c10] rounded-2xl font-bold text-base transition-all shadow-xl hover:-translate-y-0.5"
              >
                Start Trading
                <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
              </button>
              <button
                onClick={() => setActiveTab('Bridge')}
                className="w-full sm:w-auto min-h-[52px] flex items-center justify-center gap-2 px-8 py-4 bg-white dark:bg-[#13131a] border border-slate-200 dark:border-[#1f1f2e] hover:border-[#8b5cf6]/50 text-slate-900 dark:text-white rounded-2xl font-bold text-base transition-all"
              >
                <Layers size={18} className="text-[#8b5cf6]" />
                Bridge USDC to Arc
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs font-semibold text-slate-400 dark:text-[#6b6b80] pt-1">
              <span>Perps by Extended</span>
              <span className="hidden sm:inline">|</span>
              <span>Bridge and Earn by Circle</span>
              <span className="hidden sm:inline">|</span>
              <span>Swaps routed by LI.FI</span>
            </div>
          </motion.div>

          {/* Live markets card, real prices only */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2, ease: 'easeOut' }}
            className="lg:col-span-5 w-full"
          >
            <div className="rounded-[29px] p-[1px] bg-gradient-to-br from-[#8b5cf6]/60 via-transparent to-[#e5c07b]/60">
            <div className="relative bg-white dark:bg-[#13131a] backdrop-blur-xl rounded-[28px] p-6 shadow-[0_20px_50px_rgba(0,0,0,0.08)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold uppercase tracking-widest text-slate-500 dark:text-[#8a8a9e]">Live markets</h3>
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#10b981]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse" />
                  Live
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-[#1f1f2e]">
                {watch.length === 0 && WATCHLIST.map(b => (
                  <div key={b} className="flex items-center justify-between py-3.5">
                    <div className="h-4 w-20 rounded bg-slate-100 dark:bg-[#1f1f2e] animate-pulse" />
                    <div className="h-4 w-24 rounded bg-slate-100 dark:bg-[#1f1f2e] animate-pulse" />
                  </div>
                ))}
                {watch.map(m => {
                  const base = m.symbol.split('-')[0];
                  const up = m.change24h >= 0;
                  return (
                    <button
                      key={m.symbol}
                      onClick={() => { setActivePairBySymbol(m.symbol); setActiveTab('Perpetuals'); }}
                      className="w-full flex items-center justify-between py-3.5 min-h-[56px] text-left hover:bg-slate-50 dark:hover:bg-[#0c0c10] -mx-2 px-2 rounded-xl transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#0c0c10] border border-slate-200 dark:border-[#1f1f2e] flex items-center justify-center text-[11px] font-black text-slate-700 dark:text-slate-200">
                          {base.slice(0, 3)}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white leading-tight">{base}<span className="text-slate-400 font-semibold">/USD</span></p>
                          <p className="text-[11px] text-slate-500 dark:text-[#8a8a9e]">Perpetual</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-slate-900 dark:text-white number-mono tabular-nums"><LivePrice value={m.lastPrice} /></p>
                        <p className={`text-xs font-bold number-mono tabular-nums flex items-center justify-end gap-1 ${up ? 'text-[#10b981]' : 'text-red-500'}`}>
                          {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                          {up ? '+' : ''}{m.change24h.toFixed(2)}%
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => setActiveTab('Perpetuals')}
                className="mt-4 w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-[#e5c07b] hover:bg-[#d4ae6a] text-slate-900 font-bold text-sm transition-colors"
              >
                Open the trading terminal
                <ArrowRight size={16} />
              </button>
              <p className="mt-3 text-center text-[11px] text-slate-400 dark:text-[#6b6b80]">Reference prices, refreshed every second. Orders fill at the exchange price.</p>
            </div>
            </div>
          </motion.div>
        </section>

        {/* LIVE TICKER, real prices only */}
        {tickerItems.length > 0 && (
          <section
            aria-label="Live prices"
            className="mt-12 overflow-hidden rounded-2xl border border-slate-100 dark:border-[#1f1f2e] bg-slate-50/70 dark:bg-[#0f0f14] [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)]"
          >
            <motion.div
              className="flex w-max gap-10 py-3 pr-10"
              animate={reduceMotion ? undefined : { x: ['0%', '-50%'] }}
              transition={{ duration: 45, repeat: Infinity, ease: 'linear' }}
            >
              {[...tickerItems, ...tickerItems].map((m, i) => {
                const up = m.change24h >= 0;
                return (
                  <button
                    key={`${m.symbol}-${i}`}
                    onClick={() => { setActivePairBySymbol(m.symbol); setActiveTab('Perpetuals'); }}
                    className="flex items-center gap-2 text-sm whitespace-nowrap"
                  >
                    <span className="font-bold text-slate-900 dark:text-white">{m.symbol.split('-')[0]}</span>
                    <span className="number-mono tabular-nums text-slate-600 dark:text-slate-300">${formatPrice(m.lastPrice)}</span>
                    <span className={`number-mono tabular-nums text-xs font-bold ${up ? 'text-[#10b981]' : 'text-red-500'}`}>
                      {up ? '+' : ''}{m.change24h.toFixed(2)}%
                    </span>
                  </button>
                );
              })}
            </motion.div>
          </section>
        )}

        {/* TRUST STRIP */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.5 }}
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-14"
        >
          {facts.map(f => (
            <div key={f.title} className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-[#13131a] border border-slate-100 dark:border-[#1f1f2e]">
              <div className="mt-0.5 shrink-0">{f.icon}</div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{f.title}</p>
                <p className="text-xs text-slate-500 dark:text-[#8a8a9e] leading-relaxed mt-0.5">{f.text}</p>
              </div>
            </div>
          ))}
        </motion.section>

        {/* PRODUCTS */}
        <section className="mt-20">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight text-balance">Everything you do with USDC, in one terminal</h2>
            <p className="text-slate-500 dark:text-[#8a8a9e] mt-3 text-pretty">Pick a tool and go. Every action is signed by your own wallet.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {products.map((p, i) => (
              <motion.button
                key={p.title}
                onClick={() => setActiveTab(p.tab as any)}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.45, delay: (i % 3) * 0.08 }}
                whileHover={{ y: -4 }}
                className="group relative overflow-hidden text-left p-6 bg-white dark:bg-[#13131a] border border-slate-200 dark:border-[#1f1f2e] rounded-3xl hover:border-[#8b5cf6]/50 transition-colors shadow-sm"
              >
                <div className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-[#8b5cf6]/0 group-hover:bg-[#8b5cf6]/20 blur-3xl transition-colors duration-500" />
                <div className="relative flex items-start justify-between mb-5">
                  <div className="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-[#0c0c10] border border-slate-100 dark:border-[#1f1f2e] flex items-center justify-center">
                    {p.icon}
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-[#6b6b80] px-2.5 py-1 rounded-full border border-slate-200 dark:border-[#1f1f2e]">{p.tag}</span>
                </div>
                <h3 className="relative text-lg font-bold text-slate-900 dark:text-white mb-2">{p.title}</h3>
                <p className="relative text-sm text-slate-500 dark:text-[#8a8a9e] leading-relaxed text-pretty">{p.desc}</p>
                <span className="relative mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-[#8b5cf6] group-hover:gap-2.5 transition-all">
                  Open {p.title}
                  <ArrowRight size={15} />
                </span>
              </motion.button>
            ))}
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section className="mt-20">
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight text-center mb-10">Up and running in three steps</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {steps.map((s, i) => (
              <motion.div
                key={s.n}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.45, delay: i * 0.1 }}
                className="relative p-6 rounded-3xl bg-slate-50 dark:bg-[#13131a] border border-slate-100 dark:border-[#1f1f2e]"
              >
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#3b82f6] to-[#8b5cf6] text-white font-black flex items-center justify-center mb-4 number-mono">{s.n}</div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1.5">{s.title}</h3>
                <p className="text-sm text-slate-500 dark:text-[#8a8a9e] leading-relaxed">{s.text}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* FINAL CTA */}
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.5 }}
          className="mt-20 relative overflow-hidden rounded-[32px] border border-slate-200 dark:border-[#1f1f2e] bg-slate-900 dark:bg-[#13131a] p-8 sm:p-12 text-center"
        >
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[220px] bg-[#8b5cf6]/30 blur-[90px] rounded-full pointer-events-none" />
          <div className="relative">
            <Sparkles size={22} className="mx-auto text-[#e5c07b] mb-3" />
            <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight text-balance">Ready to trade on Arc?</h2>
            <p className="text-slate-300 dark:text-[#8a8a9e] mt-3 max-w-xl mx-auto text-pretty">Connect your wallet and start with a small amount. You can withdraw back to Arc at any time.</p>
            <button
              onClick={() => setActiveTab('Perpetuals')}
              className="group mt-7 inline-flex min-h-[52px] items-center justify-center gap-2 px-8 py-4 bg-white hover:bg-slate-100 text-[#0c0c10] rounded-2xl font-bold text-base transition-all hover:-translate-y-0.5"
            >
              Launch the terminal
              <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </motion.section>

        <p className="text-center text-[11px] text-slate-400 dark:text-[#6b6b80] mt-10 max-w-3xl mx-auto leading-relaxed">
          Perpetuals trading involves a high risk of loss and is not available in some regions, including the US, UK and Canada. Nothing on this page is financial advice. Prices shown are live market data.
        </p>
      </div>
    </div>
  );
}
