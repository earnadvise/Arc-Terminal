import type { StarknetDomain } from './stark';

// Extended settles on Arc now, but its API host and Stark signing scheme are unchanged.
// Browsers cannot call the host directly (no CORS), so every call goes through /api/extended.
export const EXTENDED_PROXY_BASE = '/api/extended';

/** Domain name used for the wallet's EIP-712 onboarding signatures. */
export const EXTENDED_SIGNING_DOMAIN = 'extended.exchange';

/** Host string Extended expects in the account registration message. */
export const EXTENDED_ONBOARDING_HOST = 'https://api.starknet.extended.exchange';

export const EXTENDED_STARKNET_DOMAIN: StarknetDomain = {
  name: 'Perpetuals',
  version: 'v0',
  chainId: 'SN_MAIN',
  revision: '1',
};

/** Collateral asset id in Extended's Stark settlement (USDC). */
export const EXTENDED_COLLATERAL_ID = '0x1';

/** Builder code: public identifier of your Extended client account. */
export const EXTENDED_BUILDER_ID = Number(process.env.NEXT_PUBLIC_EXTENDED_BUILDER_ID ?? '304668');

/** Builder fee charged on top of Extended's taker fee, as a fraction (0.0005 = 0.05%). */
export const EXTENDED_BUILDER_FEE = Number(process.env.NEXT_PUBLIC_EXTENDED_BUILDER_FEE ?? '0.0005');

/** Crossing buffer applied to the best bid/ask for market orders (Extended UI uses 1.5%). */
export const MARKET_ORDER_BUFFER = 0.015;

/** Orders stay valid for this long. */
export const ORDER_TTL_MS = 60 * 60 * 1000;

/** Settlement expiry is the order expiry plus this buffer. */
export const SETTLEMENT_BUFFER_MS = 14 * 24 * 60 * 60 * 1000;

export const toMarketName = (symbol: string): string => (/-USD$/.test(symbol) ? symbol : `${symbol.split(/[-/]/)[0].toUpperCase()}-USD`);

/**
 * Highest fee rate (as a fraction) Extended's schedule can charge: 5.5 bps.
 * Every order signs this as its fee cap, so a change in the user's tier or
 * staking league can never cause a rejection (error 1128). The user is still
 * charged only their actual rate; the builder fee is added on top.
 */
export const EXTENDED_MAX_FEE_RATE = '0.00055';

/**
 * Lifetime of an order that carries take profit / stop loss legs. The legs share the main order's
 * expiry (it is part of what the user signs), so it has to outlast the position. Extended caps it at 3 months.
 */
export const TPSL_ORDER_TTL_MS = 28 * 24 * 60 * 60 * 1000;

/** How far past the trigger a stop loss's limit price is set so it still fills in a fast market (1%). */
export const STOP_LOSS_SLIPPAGE = 0.01;

/**
 * What Extended reserves for an order, per 1 USDC of position value at the current price.
 * Extended's order cost is margin (1 / leverage) at the order price, plus any "open loss" (how much worse
 * than the index price the order may fill, which is the market-order buffer), plus the maximum fee.
 * Limit orders at or inside the market have no open loss.
 */
export function orderCostPerUnit(leverage: number, isMarketOrder: boolean): number {
  const buffer = isMarketOrder ? MARKET_ORDER_BUFFER : 0;
  return (1 / Math.max(leverage, 1)) * (1 + buffer) + buffer + Number(EXTENDED_MAX_FEE_RATE) + EXTENDED_BUILDER_FEE;
}
