'use client';

import React, { useState, useEffect } from 'react';
import { useAppState, AppTab } from '@/context/useAppState';
import {
  Wallet, Coins, ChevronDown, LogOut, ShieldAlert,
  Home as HomeIcon, Activity, Compass, History as HistIcon,
  ArrowLeftRight, Network, Vault as VaultIcon, Bot, Link as LinkIcon, DollarSign, Gift, Gauge
, Sun, Moon, Menu, X as CloseIcon } from 'lucide-react';
import { pathFor } from '@/lib/routes';
import { motion, AnimatePresence } from 'framer-motion';

export default function Navbar() {
  const {
    activeTab, setActiveTab,
    walletConnected, walletAddress, walletType,
    balances, connectWallet, disconnectWallet,
    isDarkMode, toggleDarkMode
  } = useAppState();

  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  // What this browser can actually use: a wallet built into the browser, or only the phone's own wallet apps.
  const [env, setEnv] = useState({ mobile: false, injected: false, rabby: false, url: '', host: '' });
  useEffect(() => {
    if (!isWalletModalOpen || typeof window === 'undefined') return;
    const w = window as any;
    setEnv({
      mobile: /Android|iPhone|iPad|iPod/i.test(navigator.userAgent),
      injected: !!w.ethereum,
      rabby: !!w.rabby,
      url: window.location.origin + window.location.pathname,
      host: window.location.host + window.location.pathname,
    });
  }, [isWalletModalOpen]);

  // Real links: a plain click switches screen without a reload, and "open in new tab" works.
  const go = (e: React.MouseEvent, tab: AppTab) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setActiveTab(tab);
    setIsDropdownOpen(false);
    setIsMoreOpen(false);
    setIsMobileOpen(false);
  };

  const mainNavItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'Home',       label: 'Home',       icon: <HomeIcon size={15} /> },
    { id: 'Perpetuals', label: 'Perpetuals', icon: <Activity size={15} /> },
    { id: 'Swap',       label: 'Swap',       icon: <ArrowLeftRight size={15} /> },
    { id: 'Bridge',     label: 'Bridge',     icon: <Network size={15} /> },
    { id: 'Portfolio',  label: 'Portfolio',  icon: <Compass size={15} /> },
    { id: 'Refer',      label: 'Refer',      icon: <Gift size={15} /> },
  ];

  const moreNavItems: { id: AppTab; label: string; icon: React.ReactNode }[] = [
    { id: 'History',    label: 'History',    icon: <HistIcon size={15} /> },
    { id: 'SafePay',    label: 'SafePay',    icon: <Bot size={15} /> },
    { id: 'Agents',     label: 'Arc AI',     icon: <Bot size={15} /> },
    { id: 'Stats',      label: 'Stats',      icon: <Gauge size={15} /> },
  ];



  return (
    <>

      
      <header className="sticky top-0 z-40 w-full border-b border-slate-200 dark:border-[#1f2f44] bg-sky-50/80 dark:bg-[#0d1b2f]/80 backdrop-blur-md px-3 sm:px-6 py-2.5 md:py-3 flex items-center justify-between gap-2">
        {/* Logo */}
        <div className="flex items-center gap-3 md:gap-8 min-w-0">
          <a
            href={pathFor('Home')}
            className="flex items-center gap-1 cursor-pointer group shrink-0"
            onClick={(e) => go(e, 'Home')}
          >
            <img 
              src="/logo.jpg" 
              alt="Arc Terminal Logo" 
              className="w-10 h-10 rounded-lg shadow-md shadow-violet-200 group-hover:scale-105 transition-transform duration-200 object-cover" 
            />
            <span className="hidden sm:inline text-base md:text-lg font-bold tracking-wider bg-gradient-to-r from-slate-900 to-slate-500 bg-clip-text text-transparent group-hover:text-slate-900 dark:hover:text-white dark:text-white transition-colors">
              ARC TERMINAL AI
            </span>
          </a>

          {/* Nav Links */}
          <nav className="hidden md:flex flex-wrap items-center gap-1">
            {mainNavItems.map(item => {
              const isActive = activeTab === item.id;
              
              const navButton = (
                <a
                  key={item.id}
                  href={pathFor(item.id)}
                  onClick={(e) => go(e, item.id)}
                  className={`relative px-4 py-1.5 rounded-md text-sm font-medium tracking-wide flex items-center gap-1.5 transition-all duration-200 ${
                    isActive ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-[#94a3b8] hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2f44] dark:hover:text-white dark:bg-[#1f2f44]/50'
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {isActive && (
                    <motion.div
                      layoutId="activeNavTab"
                      className="absolute inset-0 bg-gradient-to-r from-[#3b82f6]/10 to-[#8b5cf6]/10 border border-[#8b5cf6]/30 rounded-md -z-10"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    />
                  )}
                </a>
              );

              if (item.id === 'Portfolio') {
                return (
                  <React.Fragment key="PortfolioWithEarn">
                    <a
                      href={pathFor('Earn')}
                      onClick={(e) => go(e, 'Earn')}
                      className={`relative px-4 py-1.5 mr-1 rounded-md text-sm font-medium tracking-wide flex items-center gap-1.5 transition-all duration-200 ${
                        activeTab === 'Earn'
                          ? 'bg-slate-100 dark:bg-[#1f2f44] text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-[#1f2f44]'
                      }`}
                    >
                      <DollarSign size={15} className={activeTab === 'Earn' ? "text-[#8b5cf6]" : ""} />
                      <span>Earn</span>
                    </a>
                    {navButton}
                  </React.Fragment>
                );
              }

              return navButton;
            })}
            

            {/* More Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setIsMoreOpen(!isMoreOpen); }}
                className={`relative px-4 py-1.5 rounded-md text-sm font-medium tracking-wide flex items-center gap-1.5 transition-all duration-200 ${
                  moreNavItems.some(item => activeTab === item.id) ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-[#94a3b8] hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1f2f44] dark:hover:text-white dark:bg-[#1f2f44]/50'
                }`}
              >
                More <ChevronDown size={14} className={isMoreOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
                {moreNavItems.some(item => activeTab === item.id) && (
                  <motion.div
                    layoutId="activeNavTab"
                    className="absolute inset-0 bg-gradient-to-r from-[#3b82f6]/10 to-[#8b5cf6]/10 border border-[#8b5cf6]/30 rounded-md -z-10"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
              </button>
              
              <AnimatePresence>
                {isMoreOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 5 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full left-0 mt-1 w-48 bg-white dark:bg-[#14253d] border border-slate-200 dark:border-[#1f2f44] rounded-lg shadow-xl overflow-hidden z-50"
                  >
                    <div className="flex flex-col py-1">
                      {moreNavItems.map(item => (
                        <a
                          key={item.id}
                          href={pathFor(item.id)}
                          onClick={(e) => go(e, item.id)}
                          className={`flex items-center gap-2 px-4 py-2 text-sm text-left hover:bg-slate-50 dark:bg-[#0d1b2f] transition-colors ${activeTab === item.id ? 'text-[#8b5cf6] bg-slate-50/50 dark:bg-[#0d1b2f]/50 font-medium' : 'text-slate-700 dark:text-slate-200'}`}
                        >
                          {item.icon} {item.label}
                        </a>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          
          {/* Theme Toggle */}
          <button
            onClick={toggleDarkMode}
            className="flex items-center justify-center w-8 h-8 rounded-lg bg-white dark:bg-[#14253d] border border-slate-200 dark:border-[#1f2f44] hover:border-[#8b5cf6]/50 text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white dark:text-white transition-all duration-200"
          >
            {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
          </button>



          {/* Network Selector & Wallet */}
          {walletConnected ? (
            <div className="flex items-center gap-2">
              <div className="relative group cursor-not-allowed hidden sm:block">
                <button
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white dark:bg-[#14253d] border border-slate-200 dark:border-[#1f2f44] text-sm font-medium text-slate-900 dark:text-white transition-all duration-200 opacity-90"
                >
                  <img src="/logo.jpg" alt="Arc" className="w-4 h-4 rounded-full" />
                  <span className="text-xs font-bold">Arc Mainnet</span>
                  <ChevronDown size={14} className="text-slate-500 dark:text-[#94a3b8]" />
                </button>
                {/* Tooltip for Network Dropdown */}
                <div className="absolute top-full right-0 mt-2 w-48 bg-white dark:bg-[#14253d] border border-slate-200 dark:border-[#1f2f44] rounded-lg shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity text-center p-3 text-xs text-slate-500 dark:text-[#94a3b8] z-50">
                  Arc Terminal is currently exclusive to Arc Mainnet.
                </div>
              </div>

              <div className="relative">
                <button
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="flex items-center gap-2 px-2.5 sm:px-4 py-1.5 rounded-lg bg-white dark:bg-[#14253d] border border-slate-200 dark:border-[#1f2f44] hover:border-[#3b82f6]/50 text-sm font-medium text-slate-900 dark:text-white transition-all duration-200"
                >
                  <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
                  <span className="number-mono text-xs">
                    {walletAddress ? `${walletAddress.slice(0, 6)}...${walletAddress.slice(-4)}` : ''}
                  </span>
                  <ChevronDown size={14} className="text-slate-500 dark:text-[#94a3b8]" />
                </button>

                <AnimatePresence>
                {isDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-[#14253d] border border-slate-200 dark:border-[#1f2f44] p-3 shadow-2xl z-50"
                  >
                    <div className="text-xs text-slate-500 dark:text-[#94a3b8] mb-2 px-1">Wallet balance (USDC on Arc)</div>
                    <div className="number-mono text-lg font-bold text-slate-900 dark:text-white mb-3 px-1">
                      ${balances.USDC.toLocaleString(undefined, { minimumFractionDigits: 2 })}{' '}
                      <span className="text-xs text-[#8b5cf6]">USDC</span>
                    </div>
                    <div className="h-[1px] bg-slate-100 dark:bg-[#1f2f44] mb-2" />
                    <button
                      type="button"
                      onClick={(e) => { 
                        e.preventDefault(); 
                        e.stopPropagation(); 
                        disconnectWallet(); 
                        setIsDropdownOpen(false); 
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-sm text-[#ef4444] hover:bg-[#ef4444]/10 rounded-lg transition-colors"
                    >
                      <LogOut size={16} /> Disconnect
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            </div>
          ) : (
            <button
              onClick={() => setIsWalletModalOpen(true)}
              className="flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#3b82f6] to-[#8b5cf6] hover:from-[#4f8ff7] hover:to-[#996cf7] text-slate-900 dark:text-white text-sm font-semibold shadow-[0_0_15px_rgba(59,130,246,0.3)] transition-all duration-200 whitespace-nowrap"
            >
              <Wallet size={16} /> <span className="hidden sm:inline">Connect Wallet</span><span className="sm:hidden">Connect</span>
            </button>
          )}

          {/* Menu button (phones and small tablets) */}
          <button
            type="button"
            aria-label={isMobileOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setIsMobileOpen(v => !v)}
            className="md:hidden flex items-center justify-center w-9 h-9 rounded-lg bg-white dark:bg-[#14253d] border border-slate-200 dark:border-[#1f2f44] text-slate-700 dark:text-white"
          >
            {isMobileOpen ? <CloseIcon size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>

      {/* Phone menu: every screen, each with its own address */}
      <AnimatePresence>
        {isMobileOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="md:hidden sticky top-[53px] z-30 w-full border-b border-slate-200 dark:border-[#1f2f44] bg-sky-50 dark:bg-[#0d1b2f] px-3 py-3 grid grid-cols-2 gap-2 shadow-lg"
          >
            {[...mainNavItems, { id: 'Earn' as AppTab, label: 'Earn', icon: <DollarSign size={15} /> }, ...moreNavItems].map(item => (
              <a
                key={item.id}
                href={pathFor(item.id)}
                onClick={(e) => go(e, item.id)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium border ${
                  activeTab === item.id
                    ? 'border-[#8b5cf6]/40 bg-[#8b5cf6]/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-[#1f2f44] bg-white dark:bg-[#14253d] text-slate-600 dark:text-[#94a3b8]'
                }`}
              >
                {item.icon}{item.label}
              </a>
            ))}
          </motion.nav>
        )}
      </AnimatePresence>

      {/* Phone tab bar: the five screens people use most */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-slate-200 dark:border-[#1f2f44] bg-sky-50/95 dark:bg-[#0d1b2f]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        {([
          { id: 'Perpetuals' as AppTab, label: 'Trade', icon: <Activity size={18} /> },
          { id: 'Swap' as AppTab, label: 'Swap', icon: <ArrowLeftRight size={18} /> },
          { id: 'Bridge' as AppTab, label: 'Bridge', icon: <Network size={18} /> },
          { id: 'Earn' as AppTab, label: 'Earn', icon: <DollarSign size={18} /> },
          { id: 'Portfolio' as AppTab, label: 'Portfolio', icon: <Compass size={18} /> },
        ]).map(item => (
          <a
            key={item.id}
            href={pathFor(item.id)}
            onClick={(e) => go(e, item.id)}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold ${activeTab === item.id ? 'text-[#8b5cf6]' : 'text-slate-500 dark:text-[#94a3b8]'}`}
          >
            {item.icon}{item.label}
          </a>
        ))}
      </nav>

      {/* Wallet Modal */}
      <AnimatePresence>
        {isWalletModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsWalletModalOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md rounded-2xl bg-white dark:bg-[#14253d] border border-slate-200 dark:border-[#1f2f44] p-6 shadow-2xl z-10"
            >
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Connect Wallet</h3>
                  <p className="text-xs text-slate-500 dark:text-[#94a3b8] mt-1">Connect to Arc Mainnet to trade</p>
                </div>
                <button onClick={() => setIsWalletModalOpen(false)} className="text-slate-500 dark:text-[#94a3b8] hover:text-slate-900 dark:hover:text-white dark:text-white">✕</button>
              </div>

              <div className="grid gap-3">
                {env.mobile && !env.injected && (
                  <p className="rounded-xl border border-[#e5c07b]/30 bg-[#e5c07b]/10 px-3 py-2 text-[11px] leading-snug text-[#e5c07b]">
                    Phone browsers can't reach your wallet directly. Tap a wallet below to open ArcTerminalAI inside that app, then connect there.
                  </p>
                )}
                {([
                  { name: 'MetaMask', ready: env.injected, link: `https://metamask.app.link/dapp/${env.host}` },
                  { name: 'Coinbase Wallet', ready: env.injected, link: `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(env.url)}` },
                  { name: 'Trust Wallet', ready: env.injected, link: `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(env.url)}` },
                  { name: 'Rabby', ready: env.rabby, link: '' },
                ] as { name: string; ready: boolean; link: string }[])
                  .filter(w => !(env.mobile && !env.injected && !w.link))
                  .map(w => {
                    const useLink = env.mobile && !env.injected && !!w.link;
                    const row = (
                      <>
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-sky-100 flex items-center justify-center group-hover:scale-105 transition-transform">
                            <span className="text-xs font-bold text-[#8b5cf6]">{w.name.substring(0, 2)}</span>
                          </div>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-[#8b5cf6] transition-colors">{w.name}</span>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-[#94a3b8] bg-slate-100 dark:bg-[#1f2f44] px-2 py-0.5 rounded-md">
                          {useLink ? 'Open app' : w.ready ? 'Detected' : 'Not detected'}
                        </span>
                      </>
                    );
                    const cls = 'flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-[#0d1b2f] border border-slate-200 dark:border-[#1f2f44] hover:border-[#8b5cf6]/50 hover:bg-slate-100 dark:hover:bg-[#1f2f44] transition-all duration-200 text-left group';
                    return useLink ? (
                      <a key={w.name} href={w.link} className={cls}>{row}</a>
                    ) : (
                      <button key={w.name} onClick={async () => { await connectWallet(w.name); setIsWalletModalOpen(false); }} className={cls}>{row}</button>
                    );
                  })}
                {!env.mobile && !env.injected && (
                  <p className="text-[11px] leading-snug text-slate-500 dark:text-[#94a3b8]">
                    No browser wallet found. Install MetaMask, Rabby or another wallet extension, then reload this page.
                  </p>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
