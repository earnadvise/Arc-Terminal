'use client';

import React, { createContext, useContext } from 'react';
import { useAppState } from '@/context/useAppState';
import { useExtended } from './useExtended';

type ExtendedValue = ReturnType<typeof useExtended>;

const ExtendedContext = createContext<ExtendedValue | null>(null);

/** One shared Extended session for the whole app, so every tab shows the same balance, positions and history. */
export function ExtendedProvider({ children }: { children: React.ReactNode }) {
  const { walletAddress } = useAppState();
  const value = useExtended(walletAddress);
  return <ExtendedContext.Provider value={value}>{children}</ExtendedContext.Provider>;
}

export function useExtendedContext(): ExtendedValue {
  const ctx = useContext(ExtendedContext);
  if (!ctx) throw new Error('useExtendedContext must be used inside ExtendedProvider');
  return ctx;
}
