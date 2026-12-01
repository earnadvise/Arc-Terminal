'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  Market,
  Candlestick,
  Position,
  OpenOrder,
  HistoryItem,
  initialMarkets,
  generateCandlesticks,
  initialHistory
} from '../utils/mockData';

export type AppTab = 'Home' | 'Perpetuals' | 'Swap' | 'Bridge' | 'Buy' | 'SafePay' | 'Agents' | 'History' | 'Portfolio' | 'Earn' | 'Refer';

export interface AppNotification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  time: string;
  txHash?: string;
  explorerUrl?: string;
}

interface AppContextType {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  markets: Market[];
  activePair: Market;
  setActivePairBySymbol: (symbol: string) => void;
  positions: Position[];
  openOrders: OpenOrder[];
  history: HistoryItem[];
  walletConnected: boolean;
  walletAddress: string;
  walletType: string;
  balances: { USDC: number; walletUSDC: number; marginUSDC: number; BTC: number; ETH: number; SOL: number; ARC: number; EURC: number; USDT: number };
  setBalances: React.Dispatch<React.SetStateAction<{ USDC: number; walletUSDC: number; marginUSDC: number; BTC: number; ETH: number; SOL: number; ARC: number; EURC: number; USDT: number }>>;
  notifications: AppNotification[];
  timeframe: string;
  setTimeframe: (time: string) => void;
  candleData: Candlestick[];
  leverage: number;
  setLeverage: (lev: number) => void;
  marginMode: 'CROSS' | 'ISOLATED';
  setMarginMode: (mode: 'CROSS' | 'ISOLATED') => void;
  connectWallet: (type: string) => Promise<void>;
  disconnectWallet: () => void;
  getProvider: () => any;
  claimFaucet: () => void;
  addNotification: (type: 'info' | 'success' | 'warning' | 'error', title: string, message: string, txHash?: string) => void;
  dismissNotification: (id: string) => void;
  addHistoryItem: (item: Omit<HistoryItem, 'id' | 'time'>) => void;
  clearHistory: () => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const toggleDarkMode = () => setIsDarkMode(prev => {
    const newVal = !prev;
    try { localStorage.setItem('arc_terminal_theme', newVal ? 'dark' : 'light'); } catch {}
    return newVal;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('arc_terminal_theme');
        if (saved === 'dark') setIsDarkMode(true);
        else if (saved === 'light') setIsDarkMode(false);
        else if (window.matchMedia('(prefers-color-scheme: dark)').matches) setIsDarkMode(true);
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (isDarkMode) { document.documentElement.classList.add('dark'); document.documentElement.style.backgroundColor = '#0c0c10'; }
      else { document.documentElement.classList.remove('dark'); document.documentElement.style.backgroundColor = '#ffffff'; }
    }
  }, [isDarkMode]);


  const [activeTab, setActiveTab] = useState<AppTab>('Home');
  const [markets, setMarkets] = useState<Market[]>(initialMarkets);
  const [activePairSymbol, setActivePairSymbol] = useState<string>('BTC-PERP');
  const [timeframe, setTimeframe] = useState<string>('1h');
  const [leverageState, setLeverageState] = useState<number>(10);
  const setLeverage = (lev: number) => setLeverageState(Math.min(125, Math.max(1, lev)));
  const leverage = leverageState;
  const [marginMode, setMarginMode] = useState<'CROSS' | 'ISOLATED'>('CROSS');
  const [walletConnected, setWalletConnected] = useState<boolean>(false);
  const [walletAddress, setWalletAddress] = useState<string>('');
  const [walletType, setWalletType] = useState<string>('');
  const [balances, setBalances] = useState({ USDC: 0, walletUSDC: 0, marginUSDC: 0, BTC: 0, ETH: 0, SOL: 0, ARC: 0, EURC: 0, USDT: 0 });
  const walletAddressRef = useRef(walletAddress);
  useEffect(() => { walletAddressRef.current = walletAddress; }, [walletAddress]);

  const [positions, setPositions] = useState<Position[]>([]);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  useEffect(() => {
    const autoConnect = async () => {
      if (typeof window !== 'undefined' && (window as any).ethereum) {
        try {
          const eth = (window as any).ethereum;
          const accounts = await eth.request({ method: 'eth_accounts' });
          if (accounts && accounts.length > 0) {
            const fullAddr = accounts[0];
            setWalletConnected(true);
            setWalletAddress(fullAddr);
            setWalletType('MetaMask');
            refreshOnChainBalances(fullAddr);
          }
        } catch (e) {
          console.warn('Auto-connect failed', e);
        }
      }
    };
    autoConnect();
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && walletAddress) {
      try {
        const savedPos = localStorage.getItem(`arc_terminal_positions_${walletAddress}`);
        if (savedPos) { try { const p = JSON.parse(savedPos); setPositions(Array.isArray(p) ? p.filter(x => x && !isNaN(x.size) && !isNaN(x.margin)) : []); } catch { setPositions([]); } } else setPositions([]);
        const savedOrders = localStorage.getItem(`arc_terminal_orders_${walletAddress}`);
        if (savedOrders) setOpenOrders(JSON.parse(savedOrders)); else setOpenOrders([]);
        const savedHist = localStorage.getItem(`arc_terminal_history_${walletAddress}`);
        if (savedHist) setHistory(JSON.parse(savedHist)); else setHistory([]);
        const savedMargin = localStorage.getItem(`arc_terminal_Margin_${walletAddress}`);
        if (savedMargin) { const m = Number(savedMargin); if (!isNaN(m) && m >= 0 && m < 10000000) setBalances(prev => ({ ...prev, marginUSDC: m })); else localStorage.removeItem(`arc_terminal_Margin_${walletAddress}`); }
      } catch {}
      setIsDataLoaded(true);
    } else { setPositions([]); setOpenOrders([]); setHistory([]); setIsDataLoaded(false); }
  }, [walletAddress]);

  useEffect(() => { if (walletAddress && isDataLoaded) localStorage.setItem(`arc_terminal_positions_${walletAddress}`, JSON.stringify(positions)); }, [positions, walletAddress]);
  useEffect(() => { if (walletAddress && isDataLoaded) localStorage.setItem(`arc_terminal_orders_${walletAddress}`, JSON.stringify(openOrders)); }, [openOrders, walletAddress]);
  useEffect(() => { if (walletAddress && isDataLoaded) localStorage.setItem(`arc_terminal_history_${walletAddress}`, JSON.stringify(history)); }, [history, walletAddress, isDataLoaded]);
  useEffect(() => { if (walletAddress && isDataLoaded) localStorage.setItem(`arc_terminal_Margin_${walletAddress}`, balances.marginUSDC.toString()); }, [balances.marginUSDC, walletAddress, isDataLoaded]);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [candleData, setCandleData] = useState<Candlestick[]>([]);
  const activePair = markets.find(m => m.symbol === activePairSymbol) || markets[0];

  useEffect(() => { setCandleData(generateCandlesticks(activePair.lastPrice, 80, timeframe)); }, [activePairSymbol, timeframe]);

  const marketsRef = useRef(markets);
  const activePairRef = useRef(activePair);
  const positionsRef = useRef(positions);
  useEffect(() => { marketsRef.current = markets; activePairRef.current = activePair; positionsRef.current = positions; }, [markets, activePair, positions]);

  const tickCounter = useRef<number>(0);

  const ARC_USDC_ADDRESS = '0x3600000000000000000000000000000000000000';
  const NATIVE_DECIMALS = 18;
  const USDC_DECIMALS_LOCAL = 6;

  const padAddress = (addr: string) => addr.toLowerCase().replace('0x', '').padStart(64, '0');

  const parseHex = (hex: string | null | undefined, decimals: number, fallback: number): number => {
    if (!hex || hex === '0x' || hex === '0x0' || (hex as any)?.error) return fallback;
    try { return Number(BigInt(hex)) / (10 ** decimals); } catch { return fallback; }
  };

  const refreshOnChainBalances = async (address: string) => {
    if (!address) return;
    try {
      const rpcUrl = 'https://rpc.mainnet.arc.io';
      const req = (method: string, params: any[]) =>
        fetch(rpcUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }) }).then(r => r.json()).catch(() => null);
      const bal = (to: string) => req('eth_call', [{ to, data: '0x70a08231' + padAddress(address) }, 'latest']);
      const [nativeRes, walletUsdcRes, eurcRes, cirBtcRes] = await Promise.all([
        req('eth_getBalance', [address, 'latest']),
        bal(ARC_USDC_ADDRESS),
        bal('0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1'),
        bal('0x171A4217b86A807A64eB94757Db6849fb4bDbAA0'),
      ]);
      setBalances(prev => ({
        USDC:       parseHex(walletUsdcRes?.result, USDC_DECIMALS_LOCAL, prev.walletUSDC),
        walletUSDC: parseHex(walletUsdcRes?.result, USDC_DECIMALS_LOCAL, prev.walletUSDC),
        marginUSDC: 0, // perps margin now lives in the user's Extended account
        BTC:        parseHex(cirBtcRes?.result,     8,                   prev.BTC),
        ETH:        0,
        SOL:        0,
        ARC:        parseHex(nativeRes?.result,     NATIVE_DECIMALS,     prev.ARC),
        EURC:       parseHex(eurcRes?.result,       USDC_DECIMALS_LOCAL, prev.EURC),
        USDT:       0,
      }));
    } catch (e) { console.error('Error refreshing on-chain balances:', e); }
  };

  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (!active || !walletConnected || !walletAddressRef.current) return;
      await refreshOnChainBalances(walletAddressRef.current);
      if (active) setTimeout(poll, 2500);
    };
    if (walletConnected && walletAddress) poll();
    return () => { active = false; };
  }, [walletConnected, walletAddress]);

  useEffect(() => {
    const fetchPrices = async () => {
      try {
        const hlRes = await fetch('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: "metaAndAssetCtxs" }) }).catch(() => null);
        let apiData: Record<string, any> = {};
        if (hlRes && hlRes.ok) {
          const data = await hlRes.json();
          const meta = data[0]; const ctxs = data[1];
          meta.universe.forEach((coin: any, index: number) => {
            const symbol = coin.name + '-PERP'; const ctx = ctxs[index];
            if (ctx) {
              const markPx = parseFloat(ctx.markPx); const prevDayPx = parseFloat(ctx.prevDayPx);
              const change24h = prevDayPx > 0 ? ((markPx - prevDayPx) / prevDayPx) * 100 : 0;
              apiData[symbol] = { lastPrice: markPx, change24h: Number(change24h.toFixed(2)), high24h: 0, low24h: 0, volume24h: Math.round(parseFloat(ctx.dayNtlVlm)) };
            }
          });
          if (apiData['BTC-PERP']) apiData['ARC-PERP'] = { ...apiData['BTC-PERP'] };
        } else {
          const res = await fetch('/api/prices');
          if (!res.ok) throw new Error('API request failed');
          apiData = await res.json();
        }
        setMarkets(prev => prev.map(m => { const d = apiData[m.symbol]; if (!d) return m; return { ...m, lastPrice: d.lastPrice, change24h: d.change24h, high24h: d.high24h, low24h: d.low24h, volume24h: d.volume24h }; }));
        setPositions(prevPos => prevPos.map(pos => { const d = apiData[pos.symbol]; if (!d) return pos; const diff = pos.side === 'LONG' ? (d.lastPrice - pos.entryPrice) : (pos.entryPrice - d.lastPrice); return { ...pos, markPrice: d.lastPrice, unrealizedPnl: Number((diff * pos.size).toFixed(2)) }; }));
        setOpenOrders(prevOrders => {
          const executed: any[] = []; const remaining: typeof prevOrders = [];
          prevOrders.forEach(order => {
            const m = apiData[order.symbol]; if (!m) { remaining.push(order); return; }
            const px = m.lastPrice; let exec = false; let tpsl = false;
            if (order.type === 'LIMIT') { if (order.side === 'BUY' && px <= order.price) exec = true; if (order.side === 'SELL' && px >= order.price) exec = true; }
            else if (order.type === 'STOP') { if (order.side === 'BUY' && px >= order.price) exec = true; if (order.side === 'SELL' && px <= order.price) exec = true; }
            else if (order.type === 'TPSL') {
              if (order.tpPrice && order.side === 'BUY' && px <= order.tpPrice) { exec = true; tpsl = true; }
              if (order.slPrice && order.side === 'BUY' && px >= order.slPrice) { exec = true; tpsl = true; }
              if (order.tpPrice && order.side === 'SELL' && px >= order.tpPrice) { exec = true; tpsl = true; }
              if (order.slPrice && order.side === 'SELL' && px <= order.slPrice) { exec = true; tpsl = true; }
            }
            if (exec) executed.push({ ...order, isTpSlTrigger: tpsl }); else remaining.push(order);
          });
          if (executed.length > 0) {
            setPositions(prevPos => {
              let newPos = [...prevPos];
              executed.forEach(order => {
                if (order.isTpSlTrigger) { newPos = newPos.filter(p => p.symbol !== order.symbol); }
                else {
                  const mkt = apiData[order.symbol]; const mp = mkt ? mkt.lastPrice : order.price;
                  const side = order.side === 'BUY' ? 'LONG' : 'SHORT';
                  const margin = (order.amount * order.price) / order.leverage;
                  const idx = newPos.findIndex(p => p.symbol === order.symbol && p.side === side);
                  if (idx !== -1) {
                    const ep = newPos[idx]; const ns = ep.size + order.amount; const nm = ep.margin + margin;
                    const ne = ((ep.size * ep.entryPrice) + (order.amount * order.price)) / ns;
                    const nl = (ns * ne) / nm; const buf = ep.marginMode === 'ISOLATED' ? 0.95 : 0.98;
                    const lq = side === 'LONG' ? ne * (1 - (1/nl)*buf) : ne * (1 + (1/nl)*buf);
                    newPos[idx] = { ...ep, size: Number(ns.toFixed(6)), margin: Number(nm.toFixed(2)), entryPrice: Number(ne.toFixed(2)), markPrice: mp, leverage: Number(nl.toFixed(2)), liqPrice: Number(lq.toFixed(2)) };
                  } else {
                    const buf = order.marginMode === 'ISOLATED' ? 0.95 : 0.98;
                    const lq = side === 'LONG' ? order.price*(1-(1/order.leverage)*buf) : order.price*(1+(1/order.leverage)*buf);
                    newPos.unshift({ id: 'pos-'+Math.random().toString(36).substring(7), symbol: order.symbol, side, size: order.amount, entryPrice: order.price, markPrice: mp, liqPrice: Number(lq.toFixed(2)), margin: Number(margin.toFixed(2)), leverage: order.leverage, marginMode: order.marginMode, unrealizedPnl: 0 });
                  }
                }
              });
              return newPos;
            });
          }
          return remaining;
        });
      } catch {
        let fp: Record<string, number> = {};
        setMarkets(prev => prev.map(m => { const c = (Math.random()-0.49)*0.0015; const p = Number((m.lastPrice+(m.lastPrice*c)).toFixed(4)); fp[m.symbol]=p; return {...m,lastPrice:p}; }));
        setPositions(prev => prev.map(p => { const np = fp[p.symbol]; if (!np) return p; const d = p.side==='LONG'?(np-p.entryPrice):(p.entryPrice-np); return {...p,markPrice:np,unrealizedPnl:Number((d*p.size).toFixed(2))}; }));
      }
      setCandleData(prev => prev.length === 0 ? prev : [...prev]);
    };
    fetchPrices();
    const interval = setInterval(fetchPrices, 1000);
    return () => clearInterval(interval);
  }, [activePairSymbol]);

  const addNotification = (type: 'info'|'success'|'warning'|'error', title: string, message: string, txHash?: string, explorerUrl?: string) => {
    if (type === 'error' && (message.toLowerCase().includes('connect') || title.toLowerCase().includes('wallet'))) return;
    const id = Math.random().toString(36).substring(7);
    setNotifications(prev => [{ id, type, title, message, time: new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'}), txHash, explorerUrl }, ...prev].slice(0, 5));
    setTimeout(() => setNotifications(prev => prev.filter(n => n.id !== id)), 6000);
  };

  const dismissNotification = (id: string) => setNotifications(prev => prev.filter(n => n.id !== id));

  const addHistoryItem = (item: Omit<HistoryItem, 'id' | 'time'>) => {
    const now = new Date();
    const newItem: HistoryItem = { id: 'tx-'+Date.now()+'-'+Math.random().toString(36).substring(7), time: now.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'}), timestamp: Date.now(), ...item };
    setHistory(prev => { const updated = [newItem, ...prev].slice(0, 100); try { localStorage.setItem('arc_terminal_user_history', JSON.stringify(updated)); } catch {} return updated; });
  };

  const clearHistory = () => { setHistory([]); try { localStorage.removeItem('arc_terminal_user_history'); } catch {} };

  const connectWallet = async (type: string) => {
    let eth = (type.toLowerCase() === 'rabby' && (window as any).rabby) ? (window as any).rabby : (window as any).ethereum;
    if (eth) {
      try {
        const accounts: string[] = await eth.request({ method: 'eth_requestAccounts' });
        if (accounts && accounts.length > 0) {
          try {
            await eth.request({ method: 'wallet_addEthereumChain', params: [{ chainId: '0x13b2', chainName: 'Arc Mainnet', rpcUrls: ['https://rpc.mainnet.arc.io'], nativeCurrency: { name: 'ARC', symbol: 'ARC', decimals: 18 }, blockExplorerUrls: ['https://explorer.arc.io'] }] });
            await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x13b2' }] });
          } catch (e) { console.warn('Could not switch to Arc Mainnet:', e); }
          const fullAddr = accounts[0];
          setWalletConnected(true); setWalletAddress(fullAddr); setWalletType(type);
          refreshOnChainBalances(fullAddr);
          addNotification('success', 'Wallet Connected', `Connected ${type} (${fullAddr.slice(0,6)}...${fullAddr.slice(-4)}) on Arc Mainnet.`);
          return;
        }
      } catch (err) { console.error('Wallet connection failed:', err); return; }
    }
    addNotification('error', 'No Wallet Found', `No ${type} detected.`);
  };

  const getProvider = () => (walletType === 'rabby' && (window as any).rabby) ? (window as any).rabby : (window as any).ethereum;

  const disconnectWallet = () => {
    addNotification('info', 'Wallet Disconnected', 'Disconnected wallet.');
    setWalletConnected(false); setWalletAddress(''); setWalletType('');
    setBalances({ USDC:0, walletUSDC:0, marginUSDC:0, BTC:0, ETH:0, SOL:0, ARC:0, EURC:0, USDT:0 });
  };

  const claimFaucet = () => { if (typeof window !== 'undefined') window.open('https://faucet.circle.com/', '_blank'); addNotification('info', 'Circle Faucet', 'Opened faucet.circle.com to request USDC.'); };

  const setActivePairBySymbol = (symbol: string) => setActivePairSymbol(symbol);

  return (
    <AppContext.Provider value={{ activeTab, setActiveTab, markets, activePair, setActivePairBySymbol, positions: walletConnected ? positions : [], openOrders: walletConnected ? openOrders : [], history: walletConnected ? history : [], walletConnected, walletAddress, walletType, balances, setBalances, notifications, timeframe, setTimeframe, candleData, leverage, setLeverage, marginMode, setMarginMode, connectWallet, disconnectWallet, getProvider, claimFaucet, addNotification, dismissNotification, addHistoryItem, clearHistory, isDarkMode, toggleDarkMode }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppState() {
  const context = useContext(AppContext);
  if (context === undefined) throw new Error('useAppState must be used within an AppStateProvider');
  return context;
}
