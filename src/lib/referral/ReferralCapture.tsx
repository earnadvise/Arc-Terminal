'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Gift, X } from 'lucide-react';
import { useAppState } from '@/context/useAppState';
import { useExtendedContext } from '@/lib/extended/ExtendedContext';

const KEY = 'arc_ref';

/**
 * Remembers a ?ref=CODE invite link, shows a small banner, and links the visitor to the referrer
 * as soon as trading is unlocked. No extra wallet popup is needed.
 */
export default function ReferralCapture() {
  const { addNotification, walletConnected } = useAppState();
  const ext = useExtendedContext();
  const [code, setCode] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const attempted = useRef(false);
  const [unlocking, setUnlocking] = useState(false);

  // Read the code from the address once, store it, and tidy the address bar.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const incoming = url.searchParams.get('ref');
      if (incoming && /^[A-Za-z0-9]{4,15}$/.test(incoming)) {
        localStorage.setItem(KEY, incoming.toUpperCase());
        url.searchParams.delete('ref');
        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
      }
      setCode(localStorage.getItem(KEY));
    } catch {
      /* storage can be blocked; nothing to do */
    }
  }, []);

  // Once unlocked, link to the referrer (first link wins, handled by the server).
  useEffect(() => {
    if (!code || !ext.hasSession || attempted.current) return;
    const key = ext.getApiKey();
    if (!key) return;
    attempted.current = true;
    (async () => {
      try {
        const res = await fetch('/api/referral/attach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Api-Key': key },
          body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => ({}));
        if (data?.status === 'linked') {
          addNotification('success', 'Invite linked', `You joined through ${code}. Welcome to ArcTerminalAI.`);
        }
        // Any definite answer ends it. Network errors keep the code so the next visit tries again.
        if (res.ok || res.status === 404) {
          localStorage.removeItem(KEY);
          setCode(null);
        }
      } catch {
        attempted.current = false;
      }
    })();
  }, [code, ext.hasSession, ext, addNotification]);

  const unlockNow = async () => {
    setUnlocking(true);
    try {
      await ext.connect();
    } catch (e) {
      addNotification('error', 'Unlock failed', e instanceof Error ? e.message : 'Could not unlock trading.');
    } finally {
      setUnlocking(false);
    }
  };

  if (!code || ext.hasSession || dismissed) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md">
      <div className="flex items-center gap-3 rounded-2xl border border-[#e5c07b]/30 bg-white/95 dark:bg-[#13131a]/95 backdrop-blur px-4 py-3 shadow-xl">
        <Gift size={18} className="text-[#e5c07b] shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm text-slate-700 dark:text-slate-200 text-pretty">
            You were invited with link <span className="font-bold">{code}</span>.{' '}
            {walletConnected ? 'Unlock trading once to join.' : 'Connect your wallet, then unlock trading to join.'}
          </p>
          {walletConnected && (
            <button
              onClick={unlockNow}
              disabled={unlocking}
              className="mt-2 rounded-lg bg-[#e5c07b] px-3 py-1.5 text-xs font-bold text-slate-900 transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {unlocking ? (ext.progress ? `Step ${ext.progress.step}/${ext.progress.total}...` : 'Unlocking...') : 'Unlock and join'}
            </button>
          )}
        </div>
        <button onClick={() => setDismissed(true)} aria-label="Dismiss" className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
