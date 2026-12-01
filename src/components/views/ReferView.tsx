'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Gift, Copy, Check, Share2, Users, TrendingUp, Wallet, Clock, ArrowUpRight, Lock, Loader2 } from 'lucide-react';
import { useAppState } from '@/context/useAppState';
import { useExtendedContext } from '@/lib/extended/ExtendedContext';

interface Payout {
  amountUsdc: number;
  txHash: string | null;
  at: number;
}

interface Me {
  hasCode: boolean;
  code?: string;
  linkedTo: string | null;
  share: number;
  minPayout: number;
  referred?: number;
  trades?: number;
  volumeUsd?: number;
  earnedUsdc?: number;
  pendingUsdc?: number;
  paidUsdc?: number;
  payouts?: Payout[];
}

const usd = (n: number, d = 2) => `$${n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d })}`;
const SHARE_PCT = 40;
const SITE = 'https://arcterminalai.xyz';

export default function ReferView() {
  const { walletConnected, addNotification } = useAppState();
  const ext = useExtendedContext();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const key = ext.getApiKey();
    if (!key) return;
    setLoading(true);
    try {
      const res = await fetch('/api/referral/me', { headers: { 'X-Api-Key': key }, cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setMe(data as Me);
        setMessage('');
      } else {
        setMessage(data?.message ?? 'Could not load your referral details.');
      }
    } catch {
      setMessage('Could not load your referral details.');
    } finally {
      setLoading(false);
    }
  }, [ext]);

  useEffect(() => {
    if (!ext.hasSession) return;
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ext.hasSession]);

  const unlock = async () => {
    setUnlocking(true);
    try {
      await ext.connect();
    } catch (e) {
      addNotification('error', 'Unlock failed', e instanceof Error ? e.message : 'Could not unlock.');
    } finally {
      setUnlocking(false);
    }
  };

  const createLink = async () => {
    const key = ext.getApiKey();
    if (!key) return;
    setCreating(true);
    try {
      const res = await fetch('/api/referral/code', { method: 'POST', headers: { 'X-Api-Key': key } });
      const data = await res.json();
      if (!res.ok) {
        addNotification('error', 'Referral link', data?.message ?? 'Could not create your link.');
      } else {
        await load();
      }
    } catch {
      addNotification('error', 'Referral link', 'Could not create your link.');
    } finally {
      setCreating(false);
    }
  };

  const base = typeof window !== 'undefined' && window.location.hostname.endsWith('vercel.app') ? window.location.origin : SITE;
  const link = me?.code ? `${base}/?ref=${me.code}` : '';

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      addNotification('warning', 'Copy', 'Select the link and copy it by hand.');
    }
  };

  const shareText = `Trade perps, swap, bridge and earn with USDC on Arc. Join me on ArcTerminalAI:`;
  const shareUrl = link ? `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(link)}` : '#';

  const card = 'bg-white dark:bg-[#13131a] border border-slate-200 dark:border-[#1f1f2e] rounded-3xl';

  return (
    <main className="w-full flex-1 max-w-[1100px] mx-auto p-4 lg:p-6 space-y-6 animate-fadeIn">
      {/* Hero */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className={`${card} p-6 sm:p-8 relative overflow-hidden`}
      >
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#8b5cf6]/15 blur-[90px] pointer-events-none hidden dark:block" />
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="w-14 h-14 shrink-0 rounded-2xl bg-[#e5c07b]/15 border border-[#e5c07b]/30 flex items-center justify-center">
            <Gift size={26} className="text-[#e5c07b]" />
          </div>
          <div className="flex-1">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight text-balance">
              Invite friends. Earn {SHARE_PCT}% of our fee.
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-500 dark:text-[#8a8a9e] max-w-2xl text-pretty">
              You earn 0.02% of every trade your friends make on ArcTerminalAI. Rewards are added up daily and paid in USDC on Arc
              once you reach {usd(me?.minPayout ?? 5, 0)}. No cap, no signup form.
            </p>
          </div>
        </div>
      </motion.section>

      {/* Not connected / not unlocked */}
      {!walletConnected && (
        <section className={`${card} p-6 text-center`}>
          <p className="text-sm text-slate-500 dark:text-[#8a8a9e]">Connect your wallet to get your referral link.</p>
        </section>
      )}

      {walletConnected && !ext.hasSession && (
        <section className={`${card} p-6 flex flex-col sm:flex-row items-center justify-between gap-4`}>
          <div className="flex items-center gap-3">
            <Lock size={18} className="text-[#e5c07b]" />
            <p className="text-sm text-slate-600 dark:text-slate-300">Unlock trading once to get your link. It takes a few quick signatures and costs no gas.</p>
          </div>
          <button
            onClick={unlock}
            disabled={unlocking}
            className="px-6 py-3 rounded-2xl bg-[#e5c07b] hover:bg-[#d4ae6a] text-slate-900 font-bold text-sm disabled:opacity-60 min-h-[44px] flex items-center gap-2"
          >
            {unlocking && <Loader2 size={16} className="animate-spin" />}
            {unlocking && ext.progress ? `Step ${ext.progress.step}/${ext.progress.total}` : 'Unlock'}
          </button>
        </section>
      )}

      {message && ext.hasSession && (
        <section className={`${card} p-5 text-sm text-slate-600 dark:text-slate-300`}>{message}</section>
      )}

      {/* Link */}
      {ext.hasSession && me && !me.hasCode && (
        <section className={`${card} p-6 flex flex-col sm:flex-row items-center justify-between gap-4`}>
          <p className="text-sm text-slate-600 dark:text-slate-300">Create your personal link. It is free and takes one click.</p>
          <button
            onClick={createLink}
            disabled={creating}
            className="px-6 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-[#0c0c10] font-bold text-sm disabled:opacity-60 min-h-[44px] flex items-center gap-2"
          >
            {creating && <Loader2 size={16} className="animate-spin" />}
            Get my link
          </button>
        </section>
      )}

      {me?.hasCode && (
        <>
          <section className={`${card} p-5 sm:p-6 space-y-4`}>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500 dark:text-[#8a8a9e]">Your link</p>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 min-w-0 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-[#0c0c10] border border-slate-200 dark:border-[#1f1f2e] font-mono text-sm text-slate-800 dark:text-slate-200 truncate">
                {link}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={copy}
                  className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-[#0c0c10] font-bold text-sm min-h-[44px] flex items-center justify-center gap-2"
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-white dark:bg-[#1f1f2e] border border-slate-200 dark:border-[#2a2a3a] text-slate-800 dark:text-white font-bold text-sm min-h-[44px] flex items-center justify-center gap-2"
                >
                  <Share2 size={16} />
                  Share on X
                </a>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { label: 'People referred', value: String(me.referred ?? 0), icon: <Users size={16} /> },
              { label: 'Their volume', value: usd(me.volumeUsd ?? 0, 0), icon: <TrendingUp size={16} /> },
              { label: 'Earned', value: usd(me.earnedUsdc ?? 0), icon: <Gift size={16} /> },
              { label: 'Pending', value: usd(me.pendingUsdc ?? 0), icon: <Clock size={16} /> },
              { label: 'Paid out', value: usd(me.paidUsdc ?? 0), icon: <Wallet size={16} /> },
            ].map((s) => (
              <div key={s.label} className={`${card} p-5`}>
                <div className="flex items-center gap-2 text-slate-500 dark:text-[#8a8a9e] text-xs font-semibold">
                  {s.icon}
                  {s.label}
                </div>
                <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">{s.value}</div>
              </div>
            ))}
          </section>

          <section className={`${card} p-5 sm:p-6`}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Payouts</h2>
              <span className="text-xs text-slate-500 dark:text-[#8a8a9e]">
                {(me.pendingUsdc ?? 0) >= me.minPayout
                  ? 'Your next payout goes out in the daily run.'
                  : `Paid daily once pending reaches ${usd(me.minPayout, 0)}.`}
              </span>
            </div>
            {(me.payouts ?? []).length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-[#8a8a9e]">No payouts yet. Share your link to get started.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-[#1f1f2e]">
                {(me.payouts ?? []).map((p) => (
                  <li key={`${p.at}-${p.txHash}`} className="py-3 flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums">{new Date(p.at).toLocaleDateString()}</span>
                    <span className="font-bold text-[#10b981] tabular-nums">+{usd(p.amountUsdc)}</span>
                    {p.txHash ? (
                      <a
                        href={`https://explorer.arc.io/tx/${p.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-[#8b5cf6] hover:underline inline-flex items-center gap-1"
                      >
                        View <ArrowUpRight size={12} />
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">Pending</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {me?.linkedTo && (
        <p className="text-xs text-slate-500 dark:text-[#8a8a9e] text-center">You joined through the link {me.linkedTo}.</p>
      )}

      {loading && !me && ext.hasSession && (
        <div className="flex justify-center py-6">
          <Loader2 className="animate-spin text-slate-400" size={22} />
        </div>
      )}

      <section className={`${card} p-5 sm:p-6`}>
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">How it works</h2>
        <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
          <li>Share your link. When a friend opens it and unlocks trading, they are linked to you automatically.</li>
          <li>You earn {SHARE_PCT}% of the fee we receive on each of their trades, which is 0.02% of the trade value.</li>
          <li>Once a day, anyone with at least {usd(me?.minPayout ?? 5, 0)} pending is paid in USDC on Arc, to the wallet linked to their Extended account.</li>
        </ol>
        <p className="mt-4 text-[11px] leading-relaxed text-slate-400 dark:text-[#6a6a7e]">
          Rewards come from the builder fee ArcTerminalAI receives and can change or stop at any time. You cannot refer yourself, and
          only trades after a friend is linked count. Not available in regions Extended restricts. Rewards may be taxable where you live.
          Perpetuals trading carries a high risk of loss.
        </p>
      </section>
    </main>
  );
}
