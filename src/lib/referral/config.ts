// Referral program settings. Amounts: balances are stored in nano-USDC (1e-9), payouts in micro-USDC (1e-6).
export const REWARD_SHARE = 0.4; // referrers earn 40% of the builder fee we actually receive on their referrals' trades
export const MIN_PAYOUT_USDC = 5;
export const PER_PAYOUT_CAP_USDC = 100;
export const DEFAULT_DAILY_CAP_USDC = 200;

export const NANO_PER_USDC = 1_000_000_000;
export const MICRO_PER_USDC = 1_000_000;

export const EXTENDED_API_BASE = 'https://api.starknet.extended.exchange';
export const ARC_RPC = 'https://rpc.mainnet.arc.io';
export const ARC_USDC = '0x3600000000000000000000000000000000000000';

// Real payouts stay off until this is explicitly set to "true". Until then the job only shows what it would pay.
export const payoutsLive = () => process.env.REFERRAL_PAYOUTS_LIVE === 'true';
// Kill switch: set to "true" in Vercel to stop all payouts immediately.
export const payoutsPaused = () => process.env.REFERRAL_PAYOUTS_PAUSED === 'true';
export const dailyCapUsdc = () => {
  const n = Number(process.env.REFERRAL_DAILY_CAP_USDC);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DAILY_CAP_USDC;
};
