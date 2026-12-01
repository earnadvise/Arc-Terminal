import { getStore } from '@/lib/referral/store';
import { verifyClient } from '@/lib/referral/verify';
import { kLink, kOwner, kPayouts, kStats, type LinkRecord, type PayoutRecord } from '@/lib/referral/engine';
import { MICRO_PER_USDC, MIN_PAYOUT_USDC, NANO_PER_USDC, REWARD_SHARE } from '@/lib/referral/config';
import { fail, json } from '@/lib/referral/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The caller's referral code, numbers and recent payouts. */
export async function GET(req: Request) {
  try {
    const client = await verifyClient(req.headers.get('x-api-key'));
    const store = getStore();
    const link = await store.get<LinkRecord>(kLink(client.clientId));
    const code = await store.get<string>(kOwner(client.clientId));
    const base = { status: 'ok', share: REWARD_SHARE, minPayout: MIN_PAYOUT_USDC, linkedTo: link?.code ?? null };
    if (!code) return json({ ...base, hasCode: false });

    const s = await store.hgetall(kStats(code));
    const payouts = (await store.lrange<PayoutRecord>(kPayouts(code), 0, 19)).map((p) => ({
      amountUsdc: p.amountUsdc,
      txHash: p.txHash ?? null,
      at: p.at,
    }));
    return json({
      ...base,
      hasCode: true,
      code,
      referred: s.referred ?? 0,
      trades: s.trades ?? 0,
      volumeUsd: (s.volume ?? 0) / MICRO_PER_USDC,
      earnedUsdc: (s.earned ?? 0) / NANO_PER_USDC,
      pendingUsdc: (s.pending ?? 0) / NANO_PER_USDC,
      paidUsdc: (s.paid ?? 0) / NANO_PER_USDC,
      payouts,
    });
  } catch (e) {
    return fail(e);
  }
}
