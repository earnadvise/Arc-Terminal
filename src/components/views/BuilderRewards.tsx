'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Coins, Users, BarChart3 } from 'lucide-react';
import { useExtendedContext } from '@/lib/extended/ExtendedContext';
import { fetchBuilderStats, type BuilderStats } from '@/lib/extended/builder';

const usd = (n: number, d = 2) =>
  `$${n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d })}`;

/**
 * Builder rewards for the signed-in builder account. It renders nothing for everyone else,
 * because Extended only answers the builder dashboard for the builder's own account.
 */
export default function BuilderRewards() {
  const ext = useExtendedContext();
  const [stats, setStats] = useState<BuilderStats | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    const apiKey = ext.getApiKey();
    if (!apiKey) return;
    setLoading(true);
    try {
      setStats(await fetchBuilderStats(apiKey));
    } finally {
      setLoading(false);
    }
  }, [ext]);

  useEffect(() => {
    if (ext.hasSession) void load();
    else setStats(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ext.hasSession]);

  if (!stats) return null;

  const recent = stats.daily.slice(0, 7);
  const maxVol = Math.max(1, ...recent.map((d) => d.volume));

  return (
    <section className="bg-white dark:bg-[#13131a] border border-slate-200 dark:border-[#1f1f2e] rounded-3xl p-5 lg:p-6">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">Builder rewards</h3>
          <p className="text-xs text-slate-500 dark:text-[#8a8a9e] mt-1">
            {stats.name}. Fees are paid by Extended into your account every day at 00:00 UTC.
          </p>
        </div>
        <button
          onClick={() => void load()}
          disabled={loading}
          aria-label="Refresh builder rewards"
          className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 dark:border-[#1f1f2e] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1f1f2e] disabled:opacity-50"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-slate-50 dark:bg-[#0c0c10] border border-slate-100 dark:border-[#1f1f2e] rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8a8a9e] mb-1"><Coins size={14} />Builder fees earned</div>
          <div className="text-2xl font-black text-[#e5c07b] number-mono">{usd(stats.feesEarned, 4)}</div>
          <div className="text-[11px] text-slate-500 dark:text-[#8a8a9e] mt-1">
            From {stats.tradesCounted.toLocaleString()} trades{stats.hitLimit ? ' (latest 5,000)' : ''}
          </div>
        </div>
        <div className="bg-slate-50 dark:bg-[#0c0c10] border border-slate-100 dark:border-[#1f1f2e] rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8a8a9e] mb-1"><BarChart3 size={14} />Volume routed</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white number-mono">{usd(stats.totalVolume, 0)}</div>
          <div className="text-[11px] text-slate-500 dark:text-[#8a8a9e] mt-1">All time</div>
        </div>
        <div className="bg-slate-50 dark:bg-[#0c0c10] border border-slate-100 dark:border-[#1f1f2e] rounded-2xl p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#8a8a9e] mb-1"><Users size={14} />Active users</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white number-mono">{stats.activeUsers.toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 dark:text-[#8a8a9e] mt-1">All time</div>
        </div>
      </div>

      {recent.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500 dark:text-[#8a8a9e] border-b border-slate-100 dark:border-[#1f1f2e]">
                <th className="py-2 font-bold">Day (UTC)</th>
                <th className="font-bold">Volume</th>
                <th className="font-bold w-1/3 hidden sm:table-cell"> </th>
                <th className="font-bold">Users</th>
                <th className="font-bold text-right">Fees</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1f1f2e]">
              {recent.map((d) => (
                <tr key={d.date}>
                  <td className="py-2.5 font-bold text-slate-900 dark:text-white">{d.date}</td>
                  <td className="number-mono text-slate-700 dark:text-slate-200">{usd(d.volume, 0)}</td>
                  <td className="hidden sm:table-cell pr-4">
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#1f1f2e] overflow-hidden">
                      <div className="h-full rounded-full bg-[#e5c07b]" style={{ width: `${Math.max(2, (d.volume / maxVol) * 100)}%` }} />
                    </div>
                  </td>
                  <td className="number-mono text-slate-700 dark:text-slate-200">{d.activeUsers}</td>
                  <td className="text-right number-mono font-bold text-[#10b981]">{usd(d.fees, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-slate-500 dark:text-[#8a8a9e]">No daily activity yet.</p>
      )}
    </section>
  );
}
