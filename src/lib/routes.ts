import type { AppTab } from '@/context/useAppState';

// One address for every screen, so each can be opened, shared and bookmarked on its own.
export const TAB_PATHS: Record<AppTab, string> = {
  Home: '/',
  Perpetuals: '/perps',
  Swap: '/swap',
  Bridge: '/bridge',
  Earn: '/earn',
  Portfolio: '/portfolio',
  Refer: '/refer',
  Stats: '/stats',
  SafePay: '/safepay',
  Agents: '/ai',
  History: '/history',
  Buy: '/',
};

export const TAB_TITLES: Record<AppTab, string> = {
  Home: 'ArcTerminalAI | Trade perps on Arc, settle in USDC',
  Perpetuals: 'Perpetuals | ArcTerminalAI',
  Swap: 'Swap | ArcTerminalAI',
  Bridge: 'Bridge USDC | ArcTerminalAI',
  Earn: 'Earn | ArcTerminalAI',
  Portfolio: 'Portfolio | ArcTerminalAI',
  Refer: 'Refer and earn | ArcTerminalAI',
  Stats: 'Stats | ArcTerminalAI',
  SafePay: 'SafePay | ArcTerminalAI',
  Agents: 'Arc AI | ArcTerminalAI',
  History: 'History | ArcTerminalAI',
  Buy: 'ArcTerminalAI',
};

const PATH_TO_TAB = new Map<string, AppTab>(
  (Object.keys(TAB_PATHS) as AppTab[])
    .filter((t) => t !== 'Buy')
    .map((t) => [TAB_PATHS[t], t] as [string, AppTab]),
);

export function normalizePath(pathname: string | null | undefined): string {
  const p = (pathname || '/').split('?')[0].split('#')[0].toLowerCase();
  return p.length > 1 ? p.replace(/\/+$/, '') : '/';
}

export function tabFromPath(pathname: string | null | undefined): AppTab {
  return PATH_TO_TAB.get(normalizePath(pathname)) ?? 'Home';
}

export function isKnownPath(pathname: string): boolean {
  return PATH_TO_TAB.has(normalizePath(pathname));
}

export function pathFor(tab: AppTab): string {
  return TAB_PATHS[tab] ?? '/';
}
