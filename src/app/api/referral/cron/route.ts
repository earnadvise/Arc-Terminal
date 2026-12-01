import { getStore } from '@/lib/referral/store';
import { runDailyJob } from '@/lib/referral/engine';
import { payoutsLive, payoutsPaused } from '@/lib/referral/config';
import { createArcSender } from '@/lib/referral/payout';
import { fail, json } from '@/lib/referral/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Daily job: add up new builder fees for referred users, then pay referrers who reached the minimum.
 * Vercel calls this on a schedule and sends `Authorization: Bearer <CRON_SECRET>`. Add `?dry=1` to force a dry run.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return json({ status: 'error', message: 'CRON_SECRET is not set.' }, 500);
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return json({ status: 'error', message: 'Unauthorized' }, 401);
  try {
    const builderKey = process.env.EXTENDED_BUILDER_API_KEY;
    if (!builderKey) return json({ status: 'error', message: 'EXTENDED_BUILDER_API_KEY is not set.' }, 500);

    const forceDry = new URL(req.url).searchParams.get('dry') === '1';
    const privateKey = process.env.REFERRAL_PAYOUT_PRIVATE_KEY;
    const live = payoutsLive() && !forceDry && !!privateKey;

    const result = await runDailyJob({
      store: getStore(),
      builderKey,
      live,
      paused: payoutsPaused(),
      sender: live && privateKey ? createArcSender(privateKey) : undefined,
    });
    if (result.ok) {
      await getStore().set('ref:lastrun', {
        at: Date.now(),
        mode: result.payouts.mode,
        credited: result.accrual.credited,
        rewardUsdc: result.accrual.rewardUsdc,
        paid: result.payouts.paid.length,
      });
    }
    return json({ status: result.ok ? 'ok' : 'error', ...result });
  } catch (e) {
    return fail(e);
  }
}
