'use client';

import { usePathname } from 'next/navigation';
import { tabFromPath, pathFor, normalizePath } from '@/lib/routes';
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

export type AppTab = 'Home' | 'Perpetuals' | 'Swap' | 'Bridge' | 'Buy' | 'SafePay' | 'Agents' | 'History' | 'Portfolio' | 'Earn' | 'Refer' | 'Stats';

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
      if (isDarkMode) { document.documentElement.classList.add('dark'); document.documentElement.style.backgroundColor = '#0d1b2f'; }
      else { document.documentElement.classList.remove('dark'); document.documentElement.style.backgroundColor = '#ffffff'; }
    }
  }, [isDarkMode]);


  const pathname = usePathname();
  const [activeTab, setActiveTabState] = useState<AppTab>(() => tabFromPath(pathname));
  // Follow the address bar: the back and forward buttons, and links opened directly.
  useEffect(() => { setActiveTabState(tabFromPath(pathname)); }, [pathname]);
  const setActiveTab = (tab: AppTab) => {
    setActiveTabState(tab);
    if (typeof window === 'undefined') return;
    const path = pathFor(tab);
    if (normalizePath(window.location.pathname) !== path) window.history.pushState(null, '', path);
    window.scrollTo({ top: 0 });
  };
  // Start with one empty placeholder. The real list is Extended's markets, loaded from /api/prices in a moment.
  const [markets, setMarkets] = useState<Market[]>(() =>
    initialMarkets.filter(m => m.symbol === 'BTC-PERP').map(m => ({ ...m, symbol: 'BTC-USD', lastPrice: 0, prevPrice: 0, change24h: 0, volume24h: 0, openInterest: 0, fundingRate: 0, high24h: 0, low24h: 0 })),
  );
  const [activePairSymbol, setActivePairSymbol] = useState<string>('BTC-USD');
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
    // Prices come from our own /api/prices, which reads Extended (where orders are filled) and is cached for a couple of seconds.
    const fetchPrices = async () => {
      try {
        const res = await fetch('/api/prices', { cache: 'no-store' });
        if (!res.ok) return; // keep the last real prices; never invent one
        const data: { markets?: Market[] } = await res.json();
        const rows = data.markets;
        if (!Array.isArray(rows) || rows.length === 0) return;
        // The list is exactly Extended's markets. Keep the previous price as prevPrice so price flashes still work.
        setMarkets(prev => {
          const before = new Map(prev.map(m => [m.symbol, m.lastPrice]));
          return rows.map(m => ({ ...m, prevPrice: before.get(m.symbol) ?? m.lastPrice }));
        });
        setCandleData(prev => prev.length === 0 ? prev : [...prev]);
      } catch {
        /* offline or blocked: leave the prices as they are */
      }
    };
    fetchPrices();
    const interval = setInterval(fetchPrices, 2000);
    return () => clearInterval(interval);
  }, [activePairSymbol]);

  const lastNotice = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const addNotification = (type: 'info'|'success'|'warning'|'error', title: string, message: string, txHash?: string, explorerUrl?: string) => {
    // Show each message once: repeated identical messages within a few seconds are dropped.
    const key = `${type}|${title}|${message}`;
    const nowMs = Date.now();
    if (lastNotice.current.key === key && nowMs - lastNotice.current.at < 4000) return;
    lastNotice.current = { key, at: nowMs };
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
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    addNotification(
      'warning',
      'No wallet found in this browser',
      isMobile
        ? 'Open ArcTerminalAI inside your wallet app: in MetaMask, Coinbase Wallet or Trust Wallet, use the built-in browser and enter arcterminalai.xyz.'
        : `Install ${type} or another browser wallet, then reload this page.`,
    );
  };

  const getProvider = () => (walletType === 'rabby' && (window as any).rabby) ? (window as any).rabby : (window as any).ethereum;

  const disconnectWallet = () => {
    addNotification('info', 'Wallet Disconnected', 'Disconnected wallet.');
    setWalletConnected(false); setWalletAddress(''); setWalletType('');
    setBalances({ USDC:0, walletUSDC:0, marginUSDC:0, BTC:0, ETH:0, SOL:0, ARC:0, EURC:0, USDT:0 });
  };


  const setActivePairBySymbol = (symbol: string) => setActivePairSymbol(symbol);

  return (
    <AppContext.Provider value={{ activeTab, setActiveTab, markets, activePair, setActivePairBySymbol, positions: walletConnected ? positions : [], openOrders: walletConnected ? openOrders : [], history: walletConnected ? history : [], walletConnected, walletAddress, walletType, balances, setBalances, notifications, timeframe, setTimeframe, candleData, leverage, setLeverage, marginMode, setMarginMode, connectWallet, disconnectWallet, getProvider, addNotification, dismissNotification, addHistoryItem, clearHistory, isDarkMode, toggleDarkMode }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppState() {
  const context = useContext(AppContext);
  if (context === undefined) throw new Error('useAppState must be used within an AppStateProvider');
  return context;
}
