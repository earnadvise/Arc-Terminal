import { isAddress } from 'ethers';
import { EXTENDED_API_BASE } from './config';

export class ReferralError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = 'ReferralError';
  }
}

export interface VerifiedClient {
  clientId: number;
  wallet: string; // lowercase EVM address linked to the Extended account
}

/**
 * Ask Extended who owns this access key. The key is used once for this call and never stored.
 * The answer (client id and linked wallet) comes from Extended, so a caller cannot claim someone else's account.
 */
export async function verifyClient(apiKey: string | null, fetchFn: typeof fetch = fetch): Promise<VerifiedClient> {
  if (!apiKey || apiKey.length < 8) throw new ReferralError('Unlock trading first.', 401);
  let res: Response;
  try {
    res = await fetchFn(`${EXTENDED_API_BASE}/api/v1/user/client/info`, {
      headers: { 'X-Api-Key': apiKey, 'User-Agent': 'Mozilla/5.0 (compatible; ArcTerminalAI)' },
      cache: 'no-store',
    });
  } catch {
    throw new ReferralError('Could not reach Extended. Try again.', 502);
  }
  if (res.status === 401 || res.status === 403) throw new ReferralError('Your session is not valid. Unlock trading again.', 401);
  if (res.status === 451) throw new ReferralError('Not available in your region.', 451);
  if (!res.ok) throw new ReferralError('Extended could not confirm your account.', 502);
  const body = (await res.json().catch(() => null)) as { data?: { id?: number; evmWalletAddress?: string | null; evm_wallet_address?: string | null } } | null;
  const id = Number(body?.data?.id);
  const wallet = body?.data?.evmWalletAddress ?? body?.data?.evm_wallet_address ?? '';
  if (!Number.isFinite(id) || id <= 0) throw new ReferralError('Extended could not confirm your account.', 502);
  if (!isAddress(wallet)) throw new ReferralError('Your Extended account has no EVM wallet linked.', 400);
  return { clientId: id, wallet: wallet.toLowerCase() };
}
