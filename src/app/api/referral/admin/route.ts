import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import { getStore } from '@/lib/referral/store';
import { verifyClient, ReferralError } from '@/lib/referral/verify';
import { K_CODELIST, kStats } from '@/lib/referral/engine';
import { ARC_RPC, ARC_USDC, NANO_PER_USDC, payoutsLive, payoutsPaused } from '@/lib/referral/config';
import { EXTENDED_BUILDER_ID } from '@/lib/extended/config';
import { fail, json } from '@/lib/referral/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Payout health, for the builder account only. Never returns a key. */
export async function GET(req: Request) {
  try {
    const client = await verifyClient(req.headers.get('x-api-key'));
    if (client.clientId !== EXTENDED_BUILDER_ID) throw new ReferralError('Builder account only.', 403);

    const missing = [
      !process.env.EXTENDED_BUILDER_API_KEY && 'EXTENDED_BUILDER_API_KEY',
      !process.env.CRON_SECRET && 'CRON_SECRET',
      !process.env.REFERRAL_PAYOUT_PRIVATE_KEY && 'REFERRAL_PAYOUT_PRIVATE_KEY',
    ].filter(Boolean) as string[];

    let payoutWallet: string | null = null;
    let balanceUsdc: number | null = null;
    const pk = process.env.REFERRAL_PAYOUT_PRIVATE_KEY;
    if (pk) {
      try {
        payoutWallet = new Wallet(pk).address;
        const usdc = new Contract(ARC_USDC, ['function balanceOf(address) view returns (uint256)'], new JsonRpcProvider(ARC_RPC, 5042));
        balanceUsdc = Number(await usdc.balanceOf(payoutWallet)) / 1e6;
      } catch {
        /* leave nulls so the panel shows "unavailable" */
      }
    }

    const store = getStore();
    const codes = Array.from(new Set(await store.lrange<string>(K_CODELIST, 0, -1)));
    let owed = 0;
    for (const c of codes) owed += ((await store.hgetall(kStats(c))).pending ?? 0) / NANO_PER_USDC;
    const lastRun = await store.get<{ at: number; mode: string; credited: number; rewardUsdc: number; paid: number }>('ref:lastrun');

    return json({
      status: 'ok',
      mode: payoutsPaused() ? 'paused' : payoutsLive() ? 'live' : 'dry-run',
      payoutWallet,
      balanceUsdc,
      owedUsdc: owed,
      referrers: codes.length,
      lastRun: lastRun ?? null,
      missing,
    });
  } catch (e) {
    return fail(e);
  }
}
