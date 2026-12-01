import { EXTENDED_API_BASE, MIN_PAYOUT_USDC, MICRO_PER_USDC, NANO_PER_USDC, PER_PAYOUT_CAP_USDC, REWARD_SHARE, dailyCapUsdc } from './config';
import type { Store } from './store';

// ---------- data shapes stored in Redis ----------
export interface CodeRecord { code: string; clientId: number; wallet: string; createdAt: number }
export interface LinkRecord { code: string; createdAt: number }
export interface PayoutRecord {
  id: string;
  code: string;
  to: string;
  amountUsdc: number;
  status: 'sending' | 'paid' | 'failed';
  txHash?: string;
  error?: string;
  at: number;
}

export const kCode = (c: string) => `ref:code:${c}`;
export const kOwner = (clientId: number) => `ref:owner:${clientId}`;
export const kLink = (clientId: number) => `ref:link:${clientId}`;
export const kStats = (c: string) => `ref:stats:${c}`;
export const kPayouts = (c: string) => `ref:payouts:${c}`;
export const K_CODELIST = 'ref:codelist';
export const K_HWM = 'ref:hwm';
export const K_LOCK = 'ref:lock';
export const K_REVIEW = 'ref:review';
export const kDay = (d: string) => `ref:day:${d}`;

// ---------- builder trades ----------
export interface BuilderTrade {
  id: string; // exact trade id (64-bit, kept as text)
  time: number; // ms
  clientId: number; // the user on the builder's side of the trade
  volume: number; // USD
  builderFee: number; // USD actually earned on this trade
}

/** Extended trade ids exceed 2^53, so quote them before JSON.parse to keep every digit. */
export function parseBuilderTrades(text: string): BuilderTrade[] {
  const safe = text.replace(/("id"\s*:\s*)(\d{15,})/g, '$1"$2"');
  const body = JSON.parse(safe) as { data?: Record<string, unknown>[] };
  const out: BuilderTrade[] = [];
  for (const t of body.data ?? []) {
    const takerFee = t.takerBuilderFee != null ? Number(t.takerBuilderFee) : null;
    const makerFee = t.makerBuilderFee != null ? Number(t.makerBuilderFee) : null;
    const clientId = Number(t.takerBuilderFee != null ? t.takerId : t.makerId);
    const fee = (takerFee ?? 0) + (makerFee ?? 0);
    if (!Number.isFinite(clientId) || clientId <= 0 || !Number.isFinite(fee)) continue;
    out.push({ id: String(t.id), time: Number(t.time) || 0, clientId, volume: Number(t.volume) || 0, builderFee: fee });
  }
  return out;
}

/** Newest-first pages until we reach trades already processed. Returns new trades, oldest first. */
export async function fetchNewBuilderTrades(
  builderKey: string,
  hwm: bigint,
  fetchFn: typeof fetch = fetch,
  maxPages = 20,
): Promise<BuilderTrade[]> {
  const fresh: BuilderTrade[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page++) {
    const url = `${EXTENDED_API_BASE}/api/v1/builder/trades?limit=1000${cursor ? `&cursor=${cursor}` : ''}`;
    const res = await fetchFn(url, { headers: { 'X-Api-Key': builderKey, 'User-Agent': 'Mozilla/5.0 (compatible; ArcTerminalAI)' }, cache: 'no-store' });
    if (!res.ok) throw new Error(`Extended builder trades returned ${res.status}`);
    const rows = parseBuilderTrades(await res.text());
    if (rows.length === 0) break;
    let reachedOld = false;
    for (const r of rows) {
      if (BigInt(r.id) <= hwm) { reachedOld = true; break; }
      fresh.push(r);
    }
    if (reachedOld || rows.length < 1000) break;
    cursor = rows[rows.length - 1].id;
  }
  return fresh.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
}

// ---------- accrual ----------
export async function accrue(store: Store, trades: BuilderTrade[]) {
  let credited = 0;
  let nanoTotal = 0;
  const links = new Map<number, LinkRecord | null>();
  let newHwm = BigInt((await store.get<string>(K_HWM)) ?? '0');
  for (const t of trades) {
    const id = BigInt(t.id);
    if (id > newHwm) newHwm = id;
    if (!links.has(t.clientId)) links.set(t.clientId, await store.get<LinkRecord>(kLink(t.clientId)));
    const link = links.get(t.clientId);
    if (!link || t.time < link.createdAt) continue;
    const reward = Math.floor(t.builderFee * REWARD_SHARE * NANO_PER_USDC);
    if (reward <= 0) continue;
    // Each trade counts once, even if two runs overlap or a run is repeated.
    const first = await store.set(`ref:t:${t.id}`, 1, { nx: true, exSeconds: 60 * 60 * 24 * 45 });
    if (!first) continue;
    await store.hincr(kStats(link.code), 'pending', reward);
    await store.hincr(kStats(link.code), 'earned', reward);
    await store.hincr(kStats(link.code), 'volume', Math.round(t.volume * MICRO_PER_USDC));
    await store.hincr(kStats(link.code), 'trades', 1);
    credited += 1;
    nanoTotal += reward;
  }
  await store.set(K_HWM, newHwm.toString());
  return { processed: trades.length, credited, rewardUsdc: nanoTotal / NANO_PER_USDC, hwm: newHwm.toString() };
}

// ---------- payouts ----------
export type Sender = (to: string, amountMicro: number) => Promise<string>;

export interface PayoutSummary {
  mode: 'dry-run' | 'live' | 'paused';
  paid: { code: string; to: string; amountUsdc: number; txHash?: string }[];
  wouldPay: { code: string; to: string; amountUsdc: number }[];
  skipped: { code: string; reason: string }[];
  failed: { code: string; error: string }[];
}

const today = () => new Date().toISOString().slice(0, 10);

export async function runPayouts(store: Store, opts: { live: boolean; paused: boolean; sender?: Sender; now?: Date }): Promise<PayoutSummary> {
  const mode = opts.paused ? 'paused' : opts.live ? 'live' : 'dry-run';
  const summary: PayoutSummary = { mode, paid: [], wouldPay: [], skipped: [], failed: [] };
  if (opts.paused) return summary;

  const date = (opts.now ?? new Date()).toISOString().slice(0, 10) || today();
  const capMicro = Math.floor(dailyCapUsdc() * MICRO_PER_USDC);
  const codes = await store.lrange<string>(K_CODELIST, 0, -1);
  const seen = new Set<string>();

  for (const code of codes) {
    if (seen.has(code)) continue;
    seen.add(code);
    const stats = await store.hgetall(kStats(code));
    const pendingMicro = Math.floor((stats.pending ?? 0) / 1000);
    if (pendingMicro < MIN_PAYOUT_USDC * MICRO_PER_USDC) continue;
    const rec = await store.get<CodeRecord>(kCode(code));
    if (!rec) { summary.skipped.push({ code, reason: 'unknown code' }); continue; }

    const amountMicro = Math.min(pendingMicro, PER_PAYOUT_CAP_USDC * MICRO_PER_USDC);
    const spent = (await store.hgetall(kDay(date))).paid ?? 0;
    if (spent + amountMicro > capMicro) { summary.skipped.push({ code, reason: 'daily cap reached, will retry tomorrow' }); continue; }

    const amountUsdc = amountMicro / MICRO_PER_USDC;
    if (!opts.live || !opts.sender) {
      summary.wouldPay.push({ code, to: rec.wallet, amountUsdc });
      continue;
    }

    // One payout per referrer per day. The record is written before any money moves.
    const id = `${date}-${code}`;
    const record: PayoutRecord = { id, code, to: rec.wallet, amountUsdc, status: 'sending', at: Date.now() };
    const fresh = await store.set(`ref:payout:${id}`, record, { nx: true, exSeconds: 60 * 60 * 24 * 90 });
    if (!fresh) { summary.skipped.push({ code, reason: 'already paid today' }); continue; }

    await store.hincr(kStats(code), 'pending', -amountMicro * 1000);
    await store.hincr(kDay(date), 'paid', amountMicro);
    try {
      const txHash = await opts.sender(rec.wallet, amountMicro);
      const done: PayoutRecord = { ...record, status: 'paid', txHash };
      await store.set(`ref:payout:${id}`, done, { exSeconds: 60 * 60 * 24 * 90 });
      await store.hincr(kStats(code), 'paid', amountMicro * 1000);
      await store.lpush(kPayouts(code), done);
      summary.paid.push({ code, to: rec.wallet, amountUsdc, txHash });
    } catch (e) {
      const error = e instanceof Error ? e.message : 'payout failed';
      // The transfer did not happen, so give the balance back and release the daily cap.
      await store.hincr(kStats(code), 'pending', amountMicro * 1000);
      await store.hincr(kDay(date), 'paid', -amountMicro);
      await store.set(`ref:payout:${id}`, { ...record, status: 'failed', error }, { exSeconds: 60 * 60 * 24 * 90 });
      summary.failed.push({ code, error });
    }
  }
  return summary;
}

// ---------- the daily job ----------
export interface JobDeps {
  store: Store;
  builderKey: string;
  live: boolean;
  paused: boolean;
  sender?: Sender;
  fetchFn?: typeof fetch;
  now?: Date;
}

export async function runDailyJob(deps: JobDeps) {
  const got = await deps.store.set(K_LOCK, Date.now(), { nx: true, exSeconds: 600 });
  if (!got) return { ok: false as const, error: 'another run is in progress' };
  try {
    const hwm = BigInt((await deps.store.get<string>(K_HWM)) ?? '0');
    const trades = await fetchNewBuilderTrades(deps.builderKey, hwm, deps.fetchFn ?? fetch);
    const accrual = await accrue(deps.store, trades);
    const payouts = await runPayouts(deps.store, { live: deps.live, paused: deps.paused, sender: deps.sender, now: deps.now });
    return { ok: true as const, accrual, payouts };
  } finally {
    await deps.store.del(K_LOCK);
  }
}
