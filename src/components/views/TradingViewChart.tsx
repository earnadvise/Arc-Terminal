'use client';

import { useEffect, useRef, memo, useState } from 'react';
import { useAppState } from '@/context/useAppState';
import Datafeed from './datafeed';

export interface ChartLine {
  key: string;
  price: number;
  text: string;
  color: string;
  dashed?: boolean;
}

export interface ChartMarker {
  key: string;
  time: number; // seconds
  price: number;
  side: 'buy' | 'sell';
  text: string;
}

export interface ChartDraft {
  tp?: number;
  sl?: number;
  onChange: (next: { tp?: number; sl?: number }) => void;
}

interface Props {
  symbol: string;
  timeframe?: string;
  /** Lines for the user's position and orders. */
  lines?: ChartLine[];
  /** The user's own fills, drawn as arrows on the candles. */
  markers?: ChartMarker[];
  markPrice?: number;
  indexPrice?: number;
  /** Draggable take profit and stop loss lines for a position the user is editing. */
  draft?: ChartDraft;
}

declare global {
  interface Window {
    TradingView: any;
    Datafeeds: any;
  }
}

interface Desired {
  key: string;
  sig: string;
  dynamic: boolean;
  price: number;
  point: { time: number; price: number };
  options: Record<string, unknown>;
}

const TOGGLES_KEY = 'arc_chart_overlays';

function readToggles() {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(TOGGLES_KEY) : null;
    if (raw) return { mark: false, index: false, trades: false, ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { mark: false, index: false, trades: false };
}

function TradingViewChart({ symbol, timeframe = '60', lines = [], markers = [], markPrice, indexPrice, draft }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isDarkMode } = useAppState();
  const tvWidgetRef = useRef<any>(null);
  const shapes = useRef(new Map<string, { id: unknown; sig: string; price: number }>());
  const runId = useRef(0);
  const draftRef = useRef<ChartDraft | undefined>(draft);
  draftRef.current = draft;
  const autosaveOff = useRef<(() => void) | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const [ready, setReady] = useState(false);
  const [toggles, setToggles] = useState(readToggles);

  const setToggle = (name: 'mark' | 'index' | 'trades') => {
    setToggles((t: { mark: boolean; index: boolean; trades: boolean }) => {
      const next = { ...t, [name]: !t[name] };
      try { localStorage.setItem(TOGGLES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  // Every market uses the same Extended data as the price header and the order book.
  const tvSymbol: string = symbol;

  useEffect(() => {
    if (!containerRef.current) return;
    let disposed = false;
    setReady(false);
    shapes.current.clear();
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

      if (disposed || !window.TradingView || !containerRef.current) return;

      // The chart remembers its theme in the browser. Set it first so a light theme saved earlier
      // can never override the site's current mode.
      const mode = isDarkMode ? 'dark' : 'light';
      try { localStorage.setItem('tradingview.current_theme.name', mode); } catch { /* ignore */ }

      // Each market keeps its own drawings, indicators and chart settings in this browser.
      const stateKey = `arc_chart_state_v1:${tvSymbol}`;
      let savedState: object | undefined;
      try {
        const raw = localStorage.getItem(stateKey);
        if (raw) savedState = JSON.parse(raw);
      } catch { /* an unreadable save is ignored */ }
      const wantedResolution = ({ '1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240', '1D': '1D' } as Record<string, string>)[timeframe] ?? '60';

      const widgetOptions: Record<string, unknown> = {
        symbol: tvSymbol,
        datafeed: Datafeed,
        interval: ({ '1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240', '1D': '1D' } as Record<string, string>)[timeframe] ?? '60',
        container: containerRef.current,
        library_path: '/charting_library/',
        locale: 'en',
        // Volume bars are off by default. Users can add them from Indicators.
        // The built-in Save button is hidden: the chart saves itself after every change instead.
        disabled_features: ['create_volume_indicator_by_default', 'header_symbol_search', 'header_saveload'],
        enabled_features: ['study_templates'],
        auto_save_delay: 1,
        saved_data: savedState,
        fullscreen: false,
        autosize: true,
        theme: mode,
        overrides: {
          'paneProperties.background': isDarkMode ? '#14253d' : '#ffffff',
          'paneProperties.backgroundType': 'solid',
          // Show the time left until the current candle closes. Users can switch it off
          // in the chart settings, and the choice is remembered after a refresh.
          'mainSeriesProperties.showCountdown': true,
        }
      };

      let widget: any;
      try {
        widget = new window.TradingView.widget(widgetOptions);
      } catch {
        // A damaged save must never leave the chart empty: forget it and start fresh.
        try { localStorage.removeItem(stateKey); } catch { /* ignore */ }
        delete widgetOptions.saved_data;
        widget = new window.TradingView.widget(widgetOptions);
      }
      tvWidgetRef.current = widget;
      widget.onChartReady(async () => {
        if (disposed) return;
        // Apply the mode again once the chart exists, and force the pane background to match the page.
        try { await widget.changeTheme(mode); } catch { /* the theme option already set it */ }
        try {
          widget.applyOverrides({
            'paneProperties.background': isDarkMode ? '#14253d' : '#ffffff',
            'paneProperties.backgroundType': 'solid',
          });
        } catch { /* ignore */ }
        // Keep the app's timeframe as the source of truth, even if the saved chart used another one.
        try {
          const chart = widget.activeChart();
          if (chart.resolution() !== wantedResolution) chart.setResolution(wantedResolution);
        } catch { /* ignore */ }
        // Save drawings and indicators after every change, and when the tab is hidden.
        const saveNow = () => {
          try {
            widget.save((state: object) => {
              try { localStorage.setItem(stateKey, JSON.stringify(state)); } catch { /* storage full or blocked */ }
            });
          } catch { /* ignore */ }
        };
        const onVisibility = () => { if (document.visibilityState === 'hidden') saveNow(); };
        try {
          widget.subscribe('onAutoSaveNeeded', saveNow);
          document.addEventListener('visibilitychange', onVisibility);
          window.addEventListener('pagehide', saveNow);
          autosaveOff.current = () => {
            try { widget.unsubscribe('onAutoSaveNeeded', saveNow); } catch { /* ignore */ }
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('pagehide', saveNow);
          };
        } catch { /* saving is optional */ }
        // Report where the user drops a draggable line.
        try {
          const onDrawing = (id: unknown, type: string) => {
            if (type !== 'move' && type !== 'points_changed') return;
            const d = draftRef.current;
            if (!d) return;
            for (const [key, rec] of Array.from(shapes.current.entries())) {
              if (rec.id !== id || !key.startsWith('draft:')) continue;
              try {
                const price = Number(widget.activeChart().getShapeById(id).getPoints()[0].price);
                if (Number.isFinite(price) && price > 0) d.onChange(key === 'draft:tp' ? { tp: price } : { sl: price });
              } catch { /* ignore */ }
            }
          };
          widget.subscribe('drawing_event', onDrawing);
          unsubRef.current = () => { try { widget.unsubscribe('drawing_event', onDrawing); } catch { /* ignore */ } };
        } catch { /* dragging is optional */ }
        if (!disposed) setReady(true);
      });
    };

    initWidget();

    return () => {
      disposed = true;
      try { unsubRef.current?.(); } catch { /* ignore */ }
      unsubRef.current = null;
      try { autosaveOff.current?.(); } catch { /* ignore */ }
      autosaveOff.current = null;
      setReady(false);
      shapes.current.clear();
      if (tvWidgetRef.current !== null) {
        tvWidgetRef.current.remove();
        tvWidgetRef.current = null;
      }
    };
  }, [tvSymbol, timeframe, isDarkMode]);

  // Draw the user's position, orders, fills and the optional mark and index lines.
  const wanted: Desired[] = [];
  const nowSec = Math.floor(Date.now() / 1000);
  const lineOptions = (text: string, color: string, dashed?: boolean) => ({
    shape: 'horizontal_line', lock: true, disableSelection: true, disableSave: true, disableUndo: true, text,
    overrides: { linecolor: color, linestyle: dashed ? 2 : 0, linewidth: 1, showPrice: true, textcolor: color, horzLabelsAlign: 'right', vertLabelsAlign: 'top', fontsize: 11, bold: true },
  });
  for (const l of lines) {
    if (!(l.price > 0)) continue;
    wanted.push({ key: `line:${l.key}`, sig: `${l.price}|${l.text}|${l.color}|${l.dashed ? 1 : 0}`, dynamic: false, price: l.price, point: { time: nowSec, price: l.price }, options: lineOptions(l.text, l.color, l.dashed) });
  }
  if (draft) {
    const draggable = (text: string, color: string) => ({
      shape: 'horizontal_line', lock: false, disableSelection: false, disableSave: true, disableUndo: true, text,
      overrides: { linecolor: color, linestyle: 0, linewidth: 2, showPrice: true, textcolor: color, horzLabelsAlign: 'right', vertLabelsAlign: 'top', fontsize: 12, bold: true },
    });
    if (draft.tp && draft.tp > 0) wanted.push({ key: 'draft:tp', sig: 'draft-tp', dynamic: true, price: draft.tp, point: { time: nowSec, price: draft.tp }, options: draggable('Take profit (drag me)', '#10b981') });
    if (draft.sl && draft.sl > 0) wanted.push({ key: 'draft:sl', sig: 'draft-sl', dynamic: true, price: draft.sl, point: { time: nowSec, price: draft.sl }, options: draggable('Stop loss (drag me)', '#ef4444') });
  }
  if (toggles.mark && markPrice && markPrice > 0) wanted.push({ key: 'mark', sig: 'mark', dynamic: true, price: markPrice, point: { time: nowSec, price: markPrice }, options: lineOptions('Mark', '#8b5cf6', true) });
  if (toggles.index && indexPrice && indexPrice > 0) wanted.push({ key: 'index', sig: 'index', dynamic: true, price: indexPrice, point: { time: nowSec, price: indexPrice }, options: lineOptions('Index', '#3b82f6', true) });
  if (toggles.trades) {
    for (const m of markers.slice(0, 60)) {
      const color = m.side === 'buy' ? '#10b981' : '#ef4444';
      wanted.push({
        key: `fill:${m.key}`, sig: `${m.time}|${m.price}|${m.side}`, dynamic: false, price: m.price, point: { time: m.time, price: m.price },
        options: { shape: m.side === 'buy' ? 'arrow_up' : 'arrow_down', lock: true, disableSelection: true, disableSave: true, disableUndo: true, text: m.text, overrides: { arrowColor: color, color, showLabel: true, fontsize: 10 } },
      });
    }
  }
  const signature = wanted.map(w => `${w.key}=${w.sig}${w.dynamic ? `@${w.price}` : ''}`).join(';');

  useEffect(() => {
    const widget = tvWidgetRef.current;
    if (!ready || !widget) return;
    const run = ++runId.current;
    (async () => {
      let chart: any;
      try { chart = widget.activeChart(); } catch { return; }
      const keep = new Set(wanted.map(w => w.key));
      for (const [key, rec] of Array.from(shapes.current.entries())) {
        if (!keep.has(key)) {
          try { chart.removeEntity(rec.id); } catch { /* already gone */ }
          shapes.current.delete(key);
        }
      }
      for (const w of wanted) {
        if (run !== runId.current) return; // a newer update replaced this one
        const existing = shapes.current.get(w.key);
        if (existing && existing.sig === w.sig) {
          if (w.dynamic && existing.price !== w.price) {
            try {
              chart.getShapeById(existing.id).setPoints([w.point]);
              existing.price = w.price;
            } catch {
              try { chart.removeEntity(existing.id); } catch { /* ignore */ }
              shapes.current.delete(w.key);
            }
          }
          if (shapes.current.has(w.key)) continue;
        } else if (existing) {
          try { chart.removeEntity(existing.id); } catch { /* ignore */ }
          shapes.current.delete(w.key);
        }
        try {
          const id = await chart.createShape(w.point, w.options);
          if (run !== runId.current) { try { chart.removeEntity(id); } catch { /* ignore */ } return; }
          shapes.current.set(w.key, { id, sig: w.sig, price: w.price });
        } catch {
          // A drawing that cannot be made must never break the chart.
        }
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, signature]);

  const pill = (active: boolean) =>
    `px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${active ? 'bg-[#e5c07b]/15 text-[#e5c07b] border-[#e5c07b]/40' : 'bg-transparent text-slate-500 dark:text-[#94a3b8] border-slate-200 dark:border-[#1f2f44] hover:text-slate-800 dark:hover:text-white'}`;

  return (
    <div className={"w-full h-full relative flex flex-col"}>
      <div className="flex items-center gap-1.5 px-2 pb-1">
        <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-[#94a3b8] mr-1">Chart lines</span>
        <button type="button" onClick={() => setToggle('mark')} className={pill(toggles.mark)}>Mark</button>
        <button type="button" onClick={() => setToggle('index')} className={pill(toggles.index)}>Index</button>
        <button type="button" onClick={() => setToggle('trades')} className={pill(toggles.trades)}>My trades</button>
      </div>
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
