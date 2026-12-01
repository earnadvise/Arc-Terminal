import { randomBytes } from 'crypto';
import { getStore } from '@/lib/referral/store';
import { verifyClient } from '@/lib/referral/verify';
import { K_CODELIST, kCode, kOwner, type CodeRecord } from '@/lib/referral/engine';
import { fail, json, regionBlocked } from '@/lib/referral/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alike characters
const newCode = () => Array.from(randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join('');

/** Create (or return) the caller's referral code. The caller is identified by their Extended access key. */
export async function POST(req: Request) {
  try {
    if (regionBlocked(req)) return json({ status: 'error', message: 'Referrals are not available in your region.' }, 451);
    const client = await verifyClient(req.headers.get('x-api-key'));
    const store = getStore();

    const existing = await store.get<string>(kOwner(client.clientId));
    if (existing) {
      const rec = await store.get<CodeRecord>(kCode(existing));
      if (rec) {
        // Rewards go to the wallet linked to the Extended account, so keep it current.
        if (rec.wallet !== client.wallet) await store.set(kCode(existing), { ...rec, wallet: client.wallet });
        return json({ status: 'ok', code: existing });
      }
    }

    for (let i = 0; i < 5; i++) {
      const code = newCode();
      const rec: CodeRecord = { code, clientId: client.clientId, wallet: client.wallet, createdAt: Date.now() };
      if (await store.set(kCode(code), rec, { nx: true })) {
        await store.set(kOwner(client.clientId), code);
        await store.lpush(K_CODELIST, code);
        return json({ status: 'ok', code });
      }
    }
    return json({ status: 'error', message: 'Could not create a code. Try again.' }, 500);
  } catch (e) {
    return fail(e);
  }
}
