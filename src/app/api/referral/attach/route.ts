import { getStore } from '@/lib/referral/store';
import { verifyClient } from '@/lib/referral/verify';
import { kCode, kLink, kStats, type CodeRecord, type LinkRecord } from '@/lib/referral/engine';
import { fail, json, regionBlocked } from '@/lib/referral/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Link the caller to a referrer. First link wins, and nobody can refer themselves. */
export async function POST(req: Request) {
  try {
    if (regionBlocked(req)) return json({ status: 'error', message: 'Referrals are not available in your region.' }, 451);
    const body = (await req.json().catch(() => ({}))) as { code?: string };
    const code = String(body.code ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,15}$/.test(code)) return json({ status: 'invalid' });

    const client = await verifyClient(req.headers.get('x-api-key'));
    const store = getStore();

    const rec = await store.get<CodeRecord>(kCode(code));
    if (!rec) return json({ status: 'invalid' });
    if (rec.clientId === client.clientId || rec.wallet === client.wallet) return json({ status: 'self' });

    const link: LinkRecord = { code, createdAt: Date.now() };
    const created = await store.set(kLink(client.clientId), link, { nx: true });
    if (!created) {
      const current = await store.get<LinkRecord>(kLink(client.clientId));
      return json({ status: 'already', code: current?.code });
    }
    await store.hincr(kStats(code), 'referred', 1);
    return json({ status: 'linked', code });
  } catch (e) {
    return fail(e);
  }
}
