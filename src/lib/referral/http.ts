import { NextResponse } from 'next/server';
import { isRestrictedRegion } from '@/lib/extended/restricted';
import { ReferralError } from './verify';
import { StorageNotConfigured } from './store';

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Referral links and payouts are not offered in the regions Extended restricts. */
export function regionBlocked(req: Request): boolean {
  return isRestrictedRegion(req.headers.get('x-vercel-ip-country'), req.headers.get('x-vercel-ip-country-region'));
}

export function fail(e: unknown) {
  if (e instanceof ReferralError) return json({ status: 'error', message: e.message }, e.status);
  if (e instanceof StorageNotConfigured) return json({ status: 'error', message: 'Referrals are not switched on yet.' }, 503);
  console.error('[referral]', e);
  return json({ status: 'error', message: 'Something went wrong. Try again.' }, 500);
}
