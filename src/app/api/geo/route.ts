import { NextRequest, NextResponse } from 'next/server';
import { isRestrictedRegion } from '../../../lib/extended/restricted';

// Tells the browser whether the visitor is in a region where Extended is not available.
// The same check is enforced on the server in /api/extended, so hiding this does not bypass it.
export const dynamic = 'force-dynamic';

export function GET(req: NextRequest) {
  const country = req.headers.get('x-vercel-ip-country');
  const region = req.headers.get('x-vercel-ip-country-region');
  return NextResponse.json({ blocked: isRestrictedRegion(country, region), country: country ?? null });
}
