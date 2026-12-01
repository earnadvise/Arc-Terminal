'use client';

import { useEffect, useRef, memo, useState } from 'react';
import { useAppState } from '@/context/useAppState';
import Datafeed from './datafeed';

// Maps our internal pair symbols to TradingView symbols
const TV_SYMBOL_MAP: Record<string, string> = {
  'BTC-PERP':  'Binance:BTCUSDT',
  'ETH-PERP':  'Binance:ETHUSDT',
  'SOL-PERP':  'Binance:SOLUSDT',
  'SUI-PERP':  'Binance:SUIUSDT',
  'APT-PERP':  'Binance:APTUSDT',
  'ARC-PERP':  'Binance:BTCUSDT',
  'xau-PERP':  'TVC:GOLD',
  'xag-PERP':  'TVC:SILVER',
  'eur-PERP':  'FX:EURUSD',
  'gbp-PERP':  'FX:GBPUSD',
  'jpy-PERP':  'FX:USDJPY',
  'HYPE-PERP': 'Hyperliquid:HYPE',
  'ASTER-PERP':'Binance:ASTRUSDT',
  'LIT-PERP': 'Binance:LITUSDT',
  
};

interface Props {
  symbol: string;
  timeframe?: string;
}

declare global {
  interface Window {
    TradingView: any;
    Datafeeds: any;
  }
}

function TradingViewChart({ symbol, timeframe = '60' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  
  const { isDarkMode, markets } = useAppState();
  const tvWidgetRef = useRef<any>(null);

  // Never fall back to Bitcoin for a different market: that would show the wrong chart.
  const base = symbol.replace('-PERP', '');
  const category = markets.find(m => m.symbol === symbol)?.category;
  const tvSymbol: string | null =
    TV_SYMBOL_MAP[symbol] ?? (category === 'Crypto' && /^[A-Z][A-Z0-9]*$/.test(base) ? `Binance:${base}USDT` : null);

useEffect(() => {
    if (!containerRef.current || !tvSymbol) return;
    
    // Clear container
    containerRef.current.innerHTML = '';

    const isIframeFallback = tvSymbol.startsWith('TVC:') || tvSymbol.startsWith('FX:');
    

    if (isIframeFallback) {
      // Use the standard Iframe Widget for Forex/Commodities
      const script = document.createElement('script');
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
      script.type = 'text/javascript';
      script.async = true;
      
      const tvInterval = (() => {
        switch (timeframe) {
          case '1m':  return '1';
          case '5m':  return '5';
          case '15m': return '15';
          case '1h':  return '60';
          case '4h':  return '240';
          case '1D':  return 'D';
          default:    return '60';
        }
      })();

      script.textContent = JSON.stringify({
        autosize: true,
        symbol: tvSymbol,
        interval: tvInterval,
        timezone: 'Etc/UTC',
        theme: isDarkMode ? 'dark' : 'light',
        style: '1',
        locale: 'en',
        backgroundColor: isDarkMode ? '#13131a' : '#ffffff',
        gridColor: isDarkMode ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)',
        hide_top_toolbar: false,
        hide_legend: false,
        hide_side_toolbar: false,
        allow_symbol_change: false,
        save_image: false,
        calendar: false,
        hide_volume: true,
        enable_publishing: false,
        support_host: 'https://www.tradingview.com'
      });
      containerRef.current.appendChild(script);
      return;
    }

    // We dynamically load the scripts if they aren't loaded yet
    const loadScript = (src: string) => {
      return new Promise((resolve) => {
        if (document.querySelector(`script[src="${src}"]`)) {
          resolve(true);
          return;
        }
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => resolve(true);
        document.head.appendChild(script);
      });
    };

    const initWidget = async () => {
      await loadScript('/charting_library/charting_library.standalone.js');

      if (!window.TradingView) return;

      const widgetOptions = {
        symbol: tvSymbol,
        datafeed: Datafeed,
        interval: timeframe.replace('m', '').replace('h', '60').replace('D', '1D'),
        container: containerRef.current,
        library_path: '/charting_library/',
        locale: 'en',
        disabled_features: ['use_localstorage_for_settings', 'create_volume_indicator_by_default', 'header_symbol_search'],
        enabled_features: ['study_templates'],
        charts_storage_url: 'https://saveload.tradingview.com',
        charts_storage_api_version: '1.1',
        client_id: 'tradingview.com',
        user_id: 'public_user_id',
        fullscreen: false,
        autosize: true,
        theme: isDarkMode ? 'Dark' : 'Light',
        overrides: {
          'paneProperties.background': isDarkMode ? '#13131a' : '#ffffff',
          'paneProperties.backgroundType': 'solid',
        }
      };

      const widget = new window.TradingView.widget(widgetOptions);
      tvWidgetRef.current = widget;
    };

    initWidget();

    return () => {
      if (tvWidgetRef.current !== null) {
        tvWidgetRef.current.remove();
        tvWidgetRef.current = null;
      }
    };
  }, [tvSymbol, timeframe, isDarkMode]);

  if (!tvSymbol) {
    return (
      <div className="w-full h-full flex items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-[#1f1f2e] p-6 text-center">
        <div>
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{base} chart is not available yet</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#8a8a9e]">Prices and orders are live from Extended. You can still trade this market.</p>
        </div>
      </div>
    );
  }

  return (
    <div className={"w-full h-full relative flex flex-col"}>
      <div
        className="tradingview-widget-container w-full flex-grow rounded-xl overflow-hidden"
        ref={containerRef}
      />
      <div className="w-full text-right pr-2 pt-1 pb-1 text-xs text-gray-500">
        Charts powered by <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="hover:text-blue-500 underline">TradingView</a>
      </div>
    </div>
  );
}

export default memo(TradingViewChart);
