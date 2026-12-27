'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserProvider } from 'ethers';
import type { OpenOrder, Position } from '@/utils/mockData';
import { ExtendedError, extendedRequest } from './api';
import { EXTENDED_BUILDER_FEE, EXTENDED_BUILDER_ID, EXTENDED_MAX_FEE_RATE, toMarketName } from './config';
import {
  createApiKey,
  deriveKeysFromWallet,
  hasMismatchedAccount,
  listAccounts,
  matchAccount,
  onboardAccount,
} from './onboarding';
import { buildSignedOrder, buildSignedPositionExits, maxAffordableQty, type ExtendedMarket } from './orders';
import { executeArcDeposit, executeArcWithdraw, quoteArcDeposit, quoteArcWithdraw, type DepositQuote } from './funding';

export interface ExtendedBalance {
  equity: number;
  available: number;
  withdrawable: number;
  unrealisedPnl: number;
}

export interface ExtendedResult {
  success: boolean;
  message: string;
}

interface StoredSession {
  apiKey: string;
  vault: number;
  publicKey: string;
}

interface Unlocked extends StoredSession {
  privateKey: string;
}

interface RawPosition {
  id: number;
  market: string;
  side: 'LONG' | 'SHORT';
  leverage: string;
  size: string;
  openPrice: string;
  markPrice: string;
  liquidationPrice: string;
  margin: string;
  unrealisedPnl: string;
}

interface RawOrder {
  id: number;
  market: string;
  type: string;
  side: 'BUY' | 'SELL';
  status: string;
  price?: string;
  qty: string;
  filledQty?: string;
  trigger?: { triggerPrice?: string };
  takeProfit?: { triggerPrice?: string };
  stopLoss?: { triggerPrice?: string };
  createdTime?: number;
}

interface RawFee {
  takerFeeRate: string;
  builderFeeRate?: string;
}

const EMPTY_BALANCE: ExtendedBalance = { equity: 0, available: 0, withdrawable: 0, unrealisedPnl: 0 };
const storageKey = (address: string) => `extended:v1:${address.toLowerCase()}`;
// The trading key is only kept for the life of this browser tab (sessionStorage), never in
// localStorage, so a page reload does not need another signature but closing the tab locks it.
const tabKeyName = (address: string) => `extended:tabkey:${address.toLowerCase()}`;
const readTabKey = (address: string): { publicKey: string; privateKey: string } | null => {
  try {
    const raw = sessionStorage.getItem(tabKeyName(address));
    return raw ? (JSON.parse(raw) as { publicKey: string; privateKey: string }) : null;
  } catch {
    return null;
  }
};
const saveTabKey = (address: string, publicKey: string, privateKey: string) => {
  try {
    sessionStorage.setItem(tabKeyName(address), JSON.stringify({ publicKey, privateKey }));
  } catch {
    /* storage unavailable: the user simply signs again next time */
  }
};

export interface UnlockProgress {
  step: number;
  total: number;
  label: string;
}

const num = (v: string | number | undefined) => Number(v ?? 0) || 0;
// Pair names are Extended's own, for example BTC-USD or XAU-USD.
const toAppSymbol = (market: string) => market;

const toOpenOrder = (o: RawOrder, leverageByMarket: Record<string, number>): OpenOrder => ({
  id: String(o.id),
  symbol: toAppSymbol(o.market),
  side: o.side,
  type: o.type === 'CONDITIONAL' ? 'STOP' : o.type === 'TPSL' ? 'TPSL' : 'LIMIT',
  price: num(
    o.type === 'CONDITIONAL'
      ? o.trigger?.triggerPrice
      : o.type === 'TPSL'
        ? (o.takeProfit?.triggerPrice ?? o.stopLoss?.triggerPrice ?? o.price)
        : o.price,
  ),
  tpPrice: o.type === 'TPSL' && num(o.takeProfit?.triggerPrice) > 0 ? num(o.takeProfit?.triggerPrice) : undefined,
  slPrice: o.type === 'TPSL' && num(o.stopLoss?.triggerPrice) > 0 ? num(o.stopLoss?.triggerPrice) : undefined,
  amount: num(o.qty) - num(o.filledQty),
  leverage: leverageByMarket[o.market] ?? 0,
  marginMode: 'CROSS',
  status: o.status === 'PARTIALLY_FILLED' ? 'PARTIAL' : 'OPEN',
  time: o.createdTime ? new Date(o.createdTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
});

const toPosition = (p: RawPosition): Position => ({
  id: String(p.id),
  symbol: toAppSymbol(p.market),
  side: p.side,
  size: num(p.size),
  entryPrice: num(p.openPrice),
  markPrice: num(p.markPrice),
  liqPrice: num(p.liquidationPrice),
  margin: num(p.margin),
  leverage: num(p.leverage),
  unrealizedPnl: num(p.unrealisedPnl),
  marginMode: 'CROSS',
});

export interface ExtendedFill {
  key: string;
  time: number;
  market: string;
  side: 'BUY' | 'SELL';
  qty: number;
  price: number;
  value: number;
  fee: number;
  isTaker: boolean;
  tradeType: string;
}

export interface ExtendedClosedPosition {
  key: string;
  market: string;
  side: 'LONG' | 'SHORT';
  size: number;
  openPrice: number;
  exitPrice: number;
  leverage: number;
  realisedPnl: number;
  openedTime: number;
  closedTime: number;
  exitType: string;
}

interface RawFill {
  market: string;
  side: string;
  price?: string;
  averagePrice?: string;
  qty?: string;
  filledQty?: string;
  value?: string;
  fee?: string;
  isTaker?: boolean;
  tradeType?: string;
  createdTime?: number;
}

interface RawClosedPosition {
  market: string;
  side: string;
  size?: string;
  maxPositionSize?: string;
  openPrice?: string;
  exitPrice?: string;
  leverage?: string;
  realisedPnl?: string;
  exitType?: string;
  createdTime?: number;
  closedTime?: number;
}

/** Extended documents some timestamps in seconds and others in milliseconds. Normalise to milliseconds. */
const toMillis = (t: number | undefined) => {
  const n = Number(t ?? 0);
  return n > 0 && n < 1e12 ? n * 1000 : n;
};

const toFill = (f: RawFill, i: number): ExtendedFill => ({
  key: `${f.createdTime ?? 0}-${i}`,
  time: toMillis(f.createdTime),
  market: f.market,
  side: String(f.side).toUpperCase() === 'SELL' ? 'SELL' : 'BUY',
  qty: num(f.qty ?? f.filledQty),
  price: num(f.price ?? f.averagePrice),
  value: num(f.value),
  fee: num(f.fee),
  isTaker: Boolean(f.isTaker),
  tradeType: String(f.tradeType ?? 'TRADE').toUpperCase(),
});

const toClosedPosition = (p: RawClosedPosition, i: number): ExtendedClosedPosition => ({
  key: `${p.closedTime ?? 0}-${i}`,
  market: p.market,
  side: String(p.side).toUpperCase() === 'SHORT' ? 'SHORT' : 'LONG',
  size: num(p.maxPositionSize ?? p.size),
  openPrice: num(p.openPrice),
  exitPrice: num(p.exitPrice),
  leverage: num(p.leverage),
  realisedPnl: num(p.realisedPnl),
  openedTime: toMillis(p.createdTime),
  closedTime: toMillis(p.closedTime),
  exitType: String(p.exitType ?? 'TRADE').toUpperCase(),
});

const readStored = (address: string): StoredSession | null => {
  try {
    const raw = localStorage.getItem(storageKey(address));
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
};

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : 'Something went wrong');

export function useExtended(walletAddress: string) {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'ready'>('idle');
  const [hasSession, setHasSession] = useState(false);
  const [busy, setBusy] = useState(false);
  const [balance, setBalance] = useState<ExtendedBalance>(EMPTY_BALANCE);
  const [positions, setPositions] = useState<Position[]>([]);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [fills, setFills] = useState<ExtendedFill[]>([]);
  const [closedPositions, setClosedPositions] = useState<ExtendedClosedPosition[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [progress, setProgress] = useState<UnlockProgress | null>(null);
  const [maxLeverage, setMaxLeverage] = useState<Record<string, number>>({});
  const withdrawableRef = useRef(0);
  const unlocked = useRef<Unlocked | null>(null);
  const stored = useRef<StoredSession | null>(null);

  // Load a saved session (API key only). The Stark private key is never persisted.
  useEffect(() => {
    unlocked.current = null;
    stored.current = walletAddress ? readStored(walletAddress) : null;
    setHasSession(Boolean(stored.current));
    // Same tab, page reloaded: reuse the trading key so no signature is needed again.
    const tabKey = walletAddress ? readTabKey(walletAddress) : null;
    if (stored.current && tabKey && BigInt(tabKey.publicKey) === BigInt(stored.current.publicKey)) {
      unlocked.current = { ...stored.current, privateKey: tabKey.privateKey };
      setStatus('ready');
    } else {
      setStatus('idle');
    }
    setBalance(EMPTY_BALANCE);
    setPositions([]);
    setOpenOrders([]);
    setFills([]);
    setClosedPositions([]);
    setHistoryLoaded(false);
  }, [walletAddress]);

  /** Trade history: individual fills plus closed positions (which carry the realised PnL). */
  const refreshHistory = useCallback(async () => {
    const apiKey = stored.current?.apiKey;
    if (!apiKey) return;
    try {
      const [rawFills, rawClosed] = await Promise.all([
        extendedRequest<RawFill[]>('/api/v1/user/trades', { apiKey, query: { limit: 100 } }).catch(() => null),
        extendedRequest<RawClosedPosition[]>('/api/v1/user/positions/history', { apiKey, query: { limit: 100 } }).catch(() => null),
      ]);
      if (Array.isArray(rawFills)) {
        setFills(rawFills.map(toFill).sort((a, b) => b.time - a.time));
      }
      if (Array.isArray(rawClosed)) {
        setClosedPositions(
          rawClosed
            .filter((p) => Number(p.closedTime ?? 0) > 0)
            .map(toClosedPosition)
            .sort((a, b) => b.closedTime - a.closedTime),
        );
      }
      setHistoryLoaded(true);
    } catch (e) {
      console.warn('[extended] history refresh failed', messageOf(e));
    }
  }, []);

  const refresh = useCallback(async () => {
    const apiKey = stored.current?.apiKey;
    if (!apiKey) return;
    try {
      const [bal, pos, ords] = await Promise.all([
        extendedRequest<Record<string, string>>('/api/v1/user/balance', { apiKey }).catch((e) => {
          if (e instanceof ExtendedError && e.httpStatus === 404) return null; // 404 means a zero balance
          throw e;
        }),
        extendedRequest<RawPosition[]>('/api/v1/user/positions', { apiKey }),
        extendedRequest<RawOrder[]>('/api/v1/user/orders', { apiKey }).catch(() => [] as RawOrder[]),
      ]);
      setBalance(
        bal
          ? {
              equity: num(bal.equity),
              available: num(bal.availableForTrade),
              withdrawable: num(bal.availableForWithdrawal),
              unrealisedPnl: num(bal.unrealisedPnl),
            }
          : EMPTY_BALANCE,
      );
      const rawPositions = Array.isArray(pos) ? pos : [];
      setPositions(rawPositions.map(toPosition));
      const leverageByMarket = Object.fromEntries(rawPositions.map((p) => [p.market, num(p.leverage)]));
      setOpenOrders((Array.isArray(ords) ? ords : []).map((o) => toOpenOrder(o, leverageByMarket)));
    } catch (e) {
      console.warn('[extended] refresh failed', messageOf(e));
    }
  }, []);

  useEffect(() => {
    if (!hasSession) return;
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 5000);
    refreshHistory();
    const historyTimer = setInterval(() => {
      if (document.visibilityState === 'visible') refreshHistory();
    }, 15000);
    return () => {
      clearInterval(timer);
      clearInterval(historyTimer);
    };
  }, [hasSession, refresh, refreshHistory]);

  // Each Extended market has its own maximum leverage. Read them (public data) so the slider matches Extended.
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const markets = await extendedRequest<ExtendedMarket[]>('/api/v1/info/markets');
        if (!active || !Array.isArray(markets)) return;
        const next: Record<string, number> = {};
        for (const m of markets) {
          const lev = Math.floor(num(m.tradingConfig?.maxLeverage));
          if (m.active && lev >= 1) next[toAppSymbol(m.name)] = lev;
        }
        setMaxLeverage(next);
      } catch {
        /* keep the previous values */
      }
    };
    load();
    const timer = setInterval(load, 10 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    withdrawableRef.current = balance.withdrawable;
  }, [balance.withdrawable]);

  /** Fee preview for a deposit or withdrawal. Read-only: uses the saved access key, never asks for a signature. */
  const previewQuote = useCallback(async (kind: 'deposit' | 'withdraw', amount: string): Promise<DepositQuote | null> => {
    const apiKey = stored.current?.apiKey;
    if (!apiKey) return null;
    try {
      return kind === 'deposit'
        ? await quoteArcDeposit(apiKey, amount)
        : await quoteArcWithdraw(apiKey, amount, withdrawableRef.current);
    } catch {
      return null;
    }
  }, []);

  /** Unlock trading: one signature re-derives the Stark key. First time also creates the account and API key. */
  const connect = useCallback(async (): Promise<Unlocked> => {
    if (unlocked.current) return unlocked.current;
    const ethereum = (window as unknown as { ethereum?: ConstructorParameters<typeof BrowserProvider>[0] }).ethereum;
    if (!ethereum) throw new Error('No wallet found');
    setStatus('connecting');
    try {
      const signer = await new BrowserProvider(ethereum).getSigner();
      if ((await signer.getAddress()).toLowerCase() !== walletAddress.toLowerCase()) {
        throw new Error('Switch your wallet to the connected account and try again.');
      }
      const returning = Boolean(stored.current);
      let total = returning ? 1 : 3;
      setProgress({ step: 1, total, label: 'Confirm in your wallet: create your trading key' });
      const keys = await deriveKeysFromWallet(signer);

      let session = stored.current;
      if (!session || BigInt(session.publicKey) !== BigInt(keys.publicKey)) {
        total = 3;
        setProgress({ step: 2, total, label: 'Confirm in your wallet: find your Extended account' });
        // Extended answers 401/404 for a wallet that has no account yet, so treat that as "none".
        const accounts = await listAccounts(signer).catch((e) => {
          if (e instanceof ExtendedError && (e.httpStatus === 401 || e.httpStatus === 404)) return [];
          throw e;
        });
        if (hasMismatchedAccount(accounts, keys) && !matchAccount(accounts, keys)) {
          throw new Error(
            'This wallet already has an Extended account created with a different key (for example a Starknet wallet), so it cannot trade here.',
          );
        }
        let account = matchAccount(accounts, keys);
        if (!account) {
          total = 4;
          setProgress({ step: 3, total, label: 'Confirm in your wallet: create your Extended account' });
          account = await onboardAccount(signer, keys);
        }
        setProgress({ step: total, total, label: 'Confirm in your wallet: create your access key' });
        const apiKey = await createApiKey(signer, account);
        session = { apiKey, vault: account.l2Vault, publicKey: keys.publicKey };
        localStorage.setItem(storageKey(walletAddress), JSON.stringify(session));
        stored.current = session;
        setHasSession(true);
      }
      unlocked.current = { ...session, privateKey: keys.privateKey };
      saveTabKey(walletAddress, session.publicKey, keys.privateKey);
      setStatus('ready');
      return unlocked.current;
    } catch (e) {
      setStatus('idle');
      throw e;
    } finally {
      setProgress(null);
    }
  }, [walletAddress]);

  const submitOrder = useCallback(
    async (args: {
      symbol: string;
      side: 'BUY' | 'SELL';
      type: 'MARKET' | 'LIMIT' | 'CONDITIONAL';
      size: number;
      price?: number;
      /** Stop limit only: the order is placed on the book at `price` once the market trades through this level. */
      triggerPrice?: number;
      leverage?: number;
      reduceOnly?: boolean;
      takeProfit?: number;
      stopLoss?: number;
    }): Promise<ExtendedResult> => {
      setBusy(true);
      try {
        const session = await connect();
        const marketName = toMarketName(args.symbol);
        const [market] = await extendedRequest<ExtendedMarket[]>('/api/v1/info/markets', { query: { market: marketName } });
        if (!market || !market.active) throw new Error(`${marketName} is not available on Extended`);

        // A stop limit order waits for the trigger price, then sits on the book as a limit order.
        let trigger: { triggerPrice: string; direction: 'UP' | 'DOWN' } | undefined;
        if (args.type === 'CONDITIONAL') {
          if (!(args.triggerPrice && args.triggerPrice > 0)) throw new Error('Enter a trigger price for the stop limit order');
          if (!(args.price && args.price > 0)) throw new Error('Enter a limit price for the stop limit order');
          const mark = num(market.marketStats?.markPrice);
          if (!(mark > 0)) throw new Error('Could not read the current price. Try again in a moment.');
          if (args.triggerPrice === mark) throw new Error('The trigger price is the same as the current price. Choose a different level.');
          trigger = { triggerPrice: String(args.triggerPrice), direction: args.triggerPrice > mark ? 'UP' : 'DOWN' };
        }

        if (args.leverage && !args.reduceOnly) {
          await extendedRequest('/api/v1/user/leverage', {
            method: 'PATCH',
            apiKey: session.apiKey,
            body: { market: marketName, leverage: String(args.leverage) },
          });
        }

        const fees = await extendedRequest<RawFee[]>('/api/v1/user/fees', {
          apiKey: session.apiKey,
          query: { market: marketName, builderId: EXTENDED_BUILDER_ID },
        }).catch(() => [] as RawFee[]);
        // Sign the highest possible fee as a cap (Extended's rule since 29 Nov 2026), or the
        // fetched rate if it is ever higher. The user is only charged their actual rate.
        const fetchedRate = num(fees[0]?.takerFeeRate);
        const takerFeeRate = fetchedRate > num(EXTENDED_MAX_FEE_RATE) ? String(fetchedRate) : EXTENDED_MAX_FEE_RATE;
        const cap = num(fees[0]?.builderFeeRate);
        const builderFee = String(cap > 0 ? Math.min(EXTENDED_BUILDER_FEE, cap) : EXTENDED_BUILDER_FEE);

        // Check the order against Extended's own prices and cost rule. If the size is only slightly too
        // large (for example from the Max slider), trim it to fit instead of failing.
        let size = args.size;
        let trimmedNote = '';
        if (!args.reduceOnly) {
          const bal = await extendedRequest<Record<string, string>>('/api/v1/user/balance', { apiKey: session.apiKey }).catch(() => null);
          const available = num(bal?.availableForTrade);
          const fit = maxAffordableQty({
            market,
            side: args.side,
            type: args.type === 'CONDITIONAL' ? 'LIMIT' : args.type,
            limitPrice: args.price !== undefined ? String(args.price) : undefined,
            leverage: args.leverage ?? 1,
            available,
            takerFeeRate,
            builderFee,
          });
          const minSize = num(market.tradingConfig.minOrderSize);
          if (size > fit.toNumber()) {
            if (fit.toNumber() >= minSize && size <= fit.toNumber() * 1.15) {
              trimmedNote = ` (size trimmed from ${size} to ${fit.toString()} to fit your balance)`;
              size = fit.toNumber();
            } else {
              const coin = marketName.split('-')[0];
              throw new Error(
                fit.toNumber() >= minSize
                  ? `Not enough balance for that size. The most you can open here is about ${fit.toString()} ${coin} at ${args.leverage ?? 1}x.`
                  : `Not enough available balance to open this position at ${args.leverage ?? 1}x. Deposit more or lower the leverage.`,
              );
            }
          }
        }

        const body = buildSignedOrder(
          { vault: session.vault, publicKey: session.publicKey, privateKey: session.privateKey },
          {
            market,
            side: args.side,
            type: args.type,
            qty: String(size),
            price: args.price !== undefined ? String(args.price) : undefined,
            reduceOnly: args.reduceOnly,
            trigger,
            takeProfit: args.takeProfit ? { triggerPrice: String(args.takeProfit) } : undefined,
            stopLoss: args.stopLoss ? { triggerPrice: String(args.stopLoss) } : undefined,
            takerFeeRate,
            builderId: EXTENDED_BUILDER_ID,
            builderFee,
          },
        );
        await extendedRequest('/api/v1/user/order', { method: 'POST', apiKey: session.apiKey, body });
        setTimeout(refresh, 1500);
        setTimeout(() => void refreshHistory(), 2000);
        setTimeout(() => void refreshHistory(), 7000);
        if (trigger) {
          return {
            success: true,
            message: `Stop limit ${args.side === 'BUY' ? 'buy' : 'sell'} placed for ${body.qty} ${marketName}. It triggers when the price reaches ${trigger.triggerPrice}${trimmedNote}`,
          };
        }
        return { success: true, message: `${args.side === 'BUY' ? 'Buy' : 'Sell'} order sent for ${body.qty} ${marketName}${trimmedNote}` };
      } catch (e) {
        return { success: false, message: messageOf(e) };
      } finally {
        setBusy(false);
      }
    },
    [connect, refresh, refreshHistory],
  );

  const placeOrder = useCallback(
    (args: { symbol: string; side: 'LONG' | 'SHORT'; type: 'MARKET' | 'LIMIT' | 'CONDITIONAL'; size: number; price?: number; triggerPrice?: number; leverage?: number; takeProfit?: number; stopLoss?: number }) =>
      submitOrder({ ...args, side: args.side === 'LONG' ? 'BUY' : 'SELL' }),
    [submitOrder],
  );

  const closePosition = useCallback(
    (id: string, size?: number): Promise<ExtendedResult> => {
      const pos = positions.find((p) => p.id === id);
      if (!pos) return Promise.resolve({ success: false, message: 'Position not found' });
      return submitOrder({
        symbol: pos.symbol,
        side: pos.side === 'LONG' ? 'SELL' : 'BUY',
        type: 'MARKET',
        size: size && size > 0 && size < pos.size ? size : pos.size,
        reduceOnly: true,
      });
    },
    [positions, submitOrder],
  );

  /** Take profit / stop loss for a position that is already open. Closes the whole position when it triggers. */
  const setPositionExits = useCallback(
    async (positionId: string, exits: { takeProfit?: number; stopLoss?: number }): Promise<ExtendedResult> => {
      const pos = positions.find((p) => p.id === positionId);
      if (!pos) return { success: false, message: 'Position not found. It may already be closed.' };
      setBusy(true);
      try {
        const session = await connect();
        const marketName = toMarketName(pos.symbol);
        const [market] = await extendedRequest<ExtendedMarket[]>('/api/v1/info/markets', { query: { market: marketName } });
        const fees = await extendedRequest<RawFee[]>('/api/v1/user/fees', {
          apiKey: session.apiKey,
          query: { market: marketName, builderId: EXTENDED_BUILDER_ID },
        }).catch(() => [] as RawFee[]);
        const fetchedRate = num(fees[0]?.takerFeeRate);
        const takerFeeRate = fetchedRate > num(EXTENDED_MAX_FEE_RATE) ? String(fetchedRate) : EXTENDED_MAX_FEE_RATE;
        const cap = num(fees[0]?.builderFeeRate);
        const builderFee = String(cap > 0 ? Math.min(EXTENDED_BUILDER_FEE, cap) : EXTENDED_BUILDER_FEE);

        const body = buildSignedPositionExits(
          { vault: session.vault, publicKey: session.publicKey, privateKey: session.privateKey },
          {
            market,
            positionSide: pos.side,
            takeProfit: exits.takeProfit ? { triggerPrice: String(exits.takeProfit) } : undefined,
            stopLoss: exits.stopLoss ? { triggerPrice: String(exits.stopLoss) } : undefined,
            takerFeeRate,
            builderId: EXTENDED_BUILDER_ID,
            builderFee,
            referencePrice: pos.markPrice || pos.entryPrice,
          },
        );
        try {
          await extendedRequest('/api/v1/user/order', { method: 'POST', apiKey: session.apiKey, body });
        } catch (e) {
          if (/POSITION_TPSL_CONFLICT|already exists/i.test(messageOf(e))) {
            throw new Error('This position already has a take profit / stop loss. Cancel it in Open Orders first, then set a new one.');
          }
          throw e;
        }
        setTimeout(refresh, 1500);
        return { success: true, message: `Take profit / stop loss set for your ${pos.symbol} position.` };
      } catch (e) {
        return { success: false, message: messageOf(e) };
      } finally {
        setBusy(false);
      }
    },
    [positions, connect, refresh],
  );

  const cancelOrder = useCallback(
    async (id: string): Promise<ExtendedResult> => {
      const apiKey = stored.current?.apiKey;
      if (!apiKey) return { success: false, message: 'Trading is not unlocked yet.' };
      setBusy(true);
      try {
        await extendedRequest(`/api/v1/user/order/${encodeURIComponent(id)}`, { method: 'DELETE', apiKey });
        await refresh();
        return { success: true, message: 'Order cancelled.' };
      } catch (e) {
        return { success: false, message: messageOf(e) };
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  /** Deposit step 1: create the account if needed, then get a bridge quote so the user sees the fee. */
  const quoteDeposit = useCallback(
    async (amount: string): Promise<{ quote?: DepositQuote; message: string }> => {
      setBusy(true);
      try {
        const session = await connect();
        const quote = await quoteArcDeposit(session.apiKey, amount);
        return { quote, message: `Bridge fee ${quote.fee} USDC` };
      } catch (e) {
        return { message: messageOf(e) };
      } finally {
        setBusy(false);
      }
    },
    [connect],
  );

  /** Deposit step 2: commit the quote and send the on-chain deposit from Arc. */
  const deposit = useCallback(
    async (quote: DepositQuote): Promise<ExtendedResult> => {
      const apiKey = stored.current?.apiKey;
      const ethereum = (window as unknown as { ethereum?: ConstructorParameters<typeof BrowserProvider>[0] }).ethereum;
      if (!apiKey || !ethereum) return { success: false, message: 'Wallet or session missing. Try again.' };
      setBusy(true);
      try {
        const { txHash } = await executeArcDeposit(ethereum as never, apiKey, quote);
        setTimeout(refresh, 15000);
        setTimeout(refresh, 60000);
        return { success: true, message: `Deposit sent (${txHash.slice(0, 10)}...). It usually shows in your balance within about a minute.` };
      } catch (e) {
        return { success: false, message: messageOf(e) };
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );

  /** Withdraw step 1: quote the bridge back to Arc so the user sees the fee first. */
  const quoteWithdraw = useCallback(
    async (amount: string): Promise<{ quote?: DepositQuote; message: string }> => {
      setBusy(true);
      try {
        const session = await connect();
        const quote = await quoteArcWithdraw(session.apiKey, amount, balance.withdrawable);
        return { quote, message: `Bridge fee ${quote.fee} USDC` };
      } catch (e) {
        return { message: messageOf(e) };
      } finally {
        setBusy(false);
      }
    },
    [connect, balance.withdrawable],
  );

  /** Withdraw step 2: commit the quote and submit the signed withdrawal. */
  const withdraw = useCallback(
    async (quote: DepositQuote): Promise<ExtendedResult> => {
      setBusy(true);
      try {
        const session = await connect();
        await executeArcWithdraw(session.apiKey, quote, { privateKey: session.privateKey, publicKey: session.publicKey });
        setTimeout(refresh, 10000);
        setTimeout(refresh, 60000);
        return { success: true, message: 'Withdrawal requested. The USDC should reach your Arc wallet in about 5 minutes.' };
      } catch (e) {
        return { success: false, message: messageOf(e) };
      } finally {
        setBusy(false);
      }
    },
    [connect, refresh],
  );

  const getApiKey = useCallback(() => stored.current?.apiKey ?? null, []);

  return {
    status, hasSession, getApiKey, busy, progress, maxLeverage, previewQuote, balance, positions, openOrders, fills, closedPositions, historyLoaded, refreshHistory,
    connect, refresh, placeOrder, closePosition, setPositionExits, cancelOrder, quoteDeposit, deposit, quoteWithdraw, withdraw,
  };
}
