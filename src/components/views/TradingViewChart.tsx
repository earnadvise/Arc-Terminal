'use client';

import { useEffect, useRef, memo, useState } from 'react';
import { useAppState } from '@/context/useAppState';
import Datafeed from './datafeed';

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
  
  const { isDarkMode } = useAppState();
  const tvWidgetRef = useRef<any>(null);

  // Every market uses the same Extended data as the price header and the order book.
  const tvSymbol: string = symbol;

useEffect(() => {
    if (!containerRef.current) return;
    
    // Clear container
    containerRef.current.innerHTML = '';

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
        interval: ({ '1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240', '1D': '1D' } as Record<string, string>)[timeframe] ?? '60',
        container: containerRef.current,
        library_path: '/charting_library/',
        locale: 'en',
        disabled_features: ['create_volume_indicator_by_default', 'header_symbol_search'],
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
          // Show the time left until the current candle closes. Users can switch it off
          // in the chart settings, and the choice is remembered after a refresh.
          'mainSeriesProperties.showCountdown': true,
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
