'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BarChart3, Users, Repeat, TrendingUp, Loader2 } from 'lucide-react';
import type { PublicStats } from '@/lib/stats';

const card = 'bg-white dark:bg-[#13131a] border border-slate-200 dark:border-[#1f1f2e] rounded-3xl';

const usd = (n: number) =>
  n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : n >= 10_000 ? `$${(n / 1000).toFixed(1)}K` : `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export default function StatsView() {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/api/stats');
        const data = await res.json();
        if (!alive) return;
        if (!res.ok) { setError(data?.message || 'Stats are not available right now.'); return; }
        setStats(data as PublicStats); setError('');
      } catch { if (alive) setError('Stats are not available right now.'); }
    };
    load();
    const t = setInterval(load, 5 * 60 * 1000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const maxVol = stats ? Math.max(1, ...stats.daily.map(d => d.volume)) : 1;

  return (
    <main className="w-full flex-1 max-w-[1100px] mx-auto p-4 lg:p-6 space-y-6 animate-fadeIn">
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`${card} p-6 sm:p-8 relative overflow-hidden`}>
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#3b82f6]/15 blur-[90px] pointer-events-none hidden dark:block" />
        <div className="relative flex items-center gap-4">
          <div className="w-14 h-14 shrink-0 rounded-2xl bg-[#3b82f6]/15 border border-[#3b82f6]/30 flex items-center justify-center">
            <BarChart3 size={26} className="text-[#3b82f6]" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight text-balance">ArcTerminalAI in numbers</h1>
            <p className="text-sm text-slate-600 dark:text-[#a3a3b5] mt-1 text-pretty">
              Trading routed through ArcTerminalAI to Extended. Anonymous totals only, updated every 10 minutes.
            </p>
          </div>
        </div>
      </motion.section>

      {!stats && !error && (
        <div className={`${card} p-10 flex items-center justify-center gap-3 text-slate-500 dark:text-[#8a8a9e]`}>
          <Loader2 size={18} className="animate-spin" /> Loading stats
        </div>
      )}
      {error && !stats && <div className={`${card} p-8 text-center text-sm text-slate-600 dark:text-[#a3a3b5]`}>{error}</div>}

      {stats && (
        <>
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { icon: TrendingUp, label: 'Total volume', value: usd(stats.totals.volume), color: '#10b981' },
              { icon: Repeat, label: 'Trades', value: stats.totals.trades.toLocaleString(), color: '#3b82f6' },
              { icon: Users, label: 'Traders', value: stats.totals.traders.toLocaleString(), color: '#8b5cf6' },
              { icon: TrendingUp, label: 'Volume, last 30 days', value: usd(stats.last30d.volume), color: '#e5c07b' },
            ].map(({ icon: Icon, label, value, color }) => (
              <div key={label} className={`${card} p-5`}>
                <Icon size={16} style={{ color }} />
                <div className="text-[11px] uppercase tracking-wide text-slate-500 dark:text-[#8a8a9e] mt-3 font-semibold">{label}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white number-mono mt-1">{value}</div>
              </div>
            ))}
          </section>

          <section className={`${card} p-6`}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Daily volume, last 30 days</h2>
              <div className="text-xs text-slate-500 dark:text-[#8a8a9e] number-mono">
                7 days: {usd(stats.last7d.volume)} · {stats.last7d.traders} traders
              </div>
            </div>
            <div className="flex items-end gap-[3px] h-40" role="img" aria-label="Bar chart of daily trading volume for the last 30 days">
              {stats.daily.map(d => (
                <div key={d.date} className="flex-1 h-full flex items-end group relative">
                  <div
                    className="w-full rounded-t bg-gradient-to-t from-[#3b82f6] to-[#8b5cf6] min-h-[2px] opacity-90 group-hover:opacity-100 transition-opacity"
                    style={{ height: `${Math.max(1.5, (d.volume / maxVol) * 100)}%` }}
                  />
                  <div className="pointer-events-none absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block z-10 whitespace-nowrap rounded-lg bg-slate-900 dark:bg-[#1f1f2e] text-white text-[11px] px-2.5 py-1.5 number-mono shadow-lg">
                    {d.date}: {usd(d.volume)} · {d.trades} trades · {d.traders} traders
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 dark:text-[#6b6b80] mt-2 number-mono">
              <span>{stats.daily[0]?.date}</span>
              <span>{stats.daily[stats.daily.length - 1]?.date}</span>
            </div>
          </section>

          <p className="text-[11px] text-slate-400 dark:text-[#6b6b80] text-center text-pretty">
            Source: Extended builder data for ArcTerminalAI. No wallet addresses or fees are shown.
            {stats.truncated ? ' Totals cover the most recent 30,000 trades.' : ''} Perps carry a high risk of loss.
          </p>
        </>
      )}
    </main>
  );
}
