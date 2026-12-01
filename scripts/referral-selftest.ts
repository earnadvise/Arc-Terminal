// Self-test for the referral engine. Run with: bun scripts/referral-selftest.ts
import { MemoryStore } from '../src/lib/referral/store';
import { accrue, parseBuilderTrades, runPayouts, runDailyJob, kCode, kLink, kStats, K_CODELIST, K_HWM, type Sender } from '../src/lib/referral/engine';

let failures = 0;
const check = (name: string, ok: boolean, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};

async function seed(store: MemoryStore, code: string, referrerClient: number, wallet: string) {
  await store.set(kCode(code), { code, clientId: referrerClient, wallet, createdAt: 1 });
  await store.lpush(K_CODELIST, code);
}

// 1) parsing keeps every digit of 64-bit ids and reads both sides
{
  const text = '{"status":"OK","data":[{"id":1784963886257016833,"time":1701563440000,"takerId":2,"takerBuilderId":9,"volume":"1000","takerFee":"0.5","takerBuilderFee":"0.5","makerId":null,"makerBuilderId":null,"makerFee":null,"makerBuilderFee":null},{"id":1784963886257016832,"time":1701563439000,"makerId":3,"makerBuilderId":9,"volume":"500","makerFee":"0","makerBuilderFee":"0.25","takerId":null,"takerBuilderId":null,"takerFee":null,"takerBuilderFee":null}]}';
  const t = parseBuilderTrades(text);
  check('parse: exact 64-bit ids', t[0].id === '1784963886257016833' && t[1].id === '1784963886257016832', `${t[0].id} ${t[1].id}`);
  check('parse: taker and maker sides', t[0].clientId === 2 && t[0].builderFee === 0.5 && t[1].clientId === 3 && t[1].builderFee === 0.25);
}

const T0 = 1_700_000_000_000;
const mk = (id: string, clientId: number, time: number, fee: number, volume = 1000) => ({ id, clientId, time, builderFee: fee, volume });

// 2) accrual: 40% share, only linked clients, only after the link time, each trade once
{
  const s = new MemoryStore();
  await seed(s, 'AAA', 1, '0x' + '1'.repeat(40));
  await s.set(kLink(2), { code: 'AAA', createdAt: T0 });
  const trades = [
    mk('100000000000000001', 2, T0 - 1000, 1),   // before the link: no reward
    mk('100000000000000002', 2, T0 + 1000, 1),   // 0.4
    mk('100000000000000003', 2, T0 + 2000, 0.5), // 0.2
    mk('100000000000000004', 3, T0 + 3000, 9),   // not referred
  ];
  const r1 = await accrue(s, trades);
  let st = await s.hgetall(kStats('AAA'));
  check('accrue: 40% of fees, linked + after link only', Math.abs(st.pending / 1e9 - 0.6) < 1e-9, `pending ${st.pending / 1e9}`);
  check('accrue: credited count', r1.credited === 2);
  await accrue(s, trades);
  st = await s.hgetall(kStats('AAA'));
  check('accrue: running twice does not double count', Math.abs(st.pending / 1e9 - 0.6) < 1e-9, `pending ${st.pending / 1e9}`);
  check('accrue: high-water mark is the highest id', (await s.get<string>(K_HWM)) === '100000000000000004');
}

// 3) payouts
const fakeOk: Sender = async (to, micro) => `0xtx_${to.slice(0, 6)}_${micro}`;
{
  const s = new MemoryStore();
  await seed(s, 'LOW', 1, '0x' + 'a'.repeat(40));
  await s.hincr(kStats('LOW'), 'pending', 4_900_000_000); // $4.90
  const r = await runPayouts(s, { live: true, paused: false, sender: fakeOk });
  check('payout: below $5 is not paid', r.paid.length === 0 && r.wouldPay.length === 0);

  await s.hincr(kStats('LOW'), 'pending', 200_000_000); // now $5.10
  const dry = await runPayouts(s, { live: false, paused: false });
  check('payout: dry-run reports without sending', dry.mode === 'dry-run' && dry.wouldPay.length === 1 && dry.paid.length === 0);
  check('payout: dry-run leaves the balance alone', (await s.hgetall(kStats('LOW'))).pending === 5_100_000_000);

  const paused = await runPayouts(s, { live: true, paused: true, sender: fakeOk });
  check('payout: pause switch stops everything', paused.mode === 'paused' && paused.paid.length === 0);

  const live = await runPayouts(s, { live: true, paused: false, sender: fakeOk });
  const st = await s.hgetall(kStats('LOW'));
  check('payout: live pays and moves pending to paid', live.paid.length === 1 && st.pending === 0 && st.paid === 5_100_000_000, JSON.stringify(live.paid));

  await s.hincr(kStats('LOW'), 'pending', 6_000_000_000);
  const again = await runPayouts(s, { live: true, paused: false, sender: fakeOk });
  check('payout: only one payout per referrer per day', again.paid.length === 0 && again.skipped[0]?.reason === 'already paid today');
}
{
  const s = new MemoryStore();
  await seed(s, 'BAD', 1, '0x' + 'b'.repeat(40));
  await s.hincr(kStats('BAD'), 'pending', 10_000_000_000);
  const boom: Sender = async () => { throw new Error('rpc down'); };
  const r = await runPayouts(s, { live: true, paused: false, sender: boom });
  const st = await s.hgetall(kStats('BAD'));
  check('payout: failed transfer gives the balance back', r.failed.length === 1 && st.pending === 10_000_000_000);
}
{
  const s = new MemoryStore();
  for (const c of ['C1', 'C2', 'C3']) {
    await seed(s, c, 1, '0x' + '2'.repeat(40));
    await s.hincr(kStats(c), 'pending', 150_000_000_000); // $150 each
  }
  const r = await runPayouts(s, { live: true, paused: false, sender: fakeOk });
  const total = r.paid.reduce((a, p) => a + p.amountUsdc, 0);
  check('payout: per-payout cap $100 and daily cap $200', r.paid.length === 2 && total === 200 && r.skipped.length === 1, `paid ${r.paid.length}, total ${total}`);
  const firstPaid = r.paid[0].code;
  const left = await s.hgetall(kStats(firstPaid));
  check('payout: capped payout keeps the rest pending', left.pending === 50_000_000_000, `pending ${left.pending / 1e9}`);
}

// 4) full job with a mocked Extended
{
  const s = new MemoryStore();
  await seed(s, 'JOB', 1, '0x' + '3'.repeat(40));
  await s.set(kLink(2), { code: 'JOB', createdAt: T0 });
  // Built by hand so the 64-bit ids keep every digit, exactly as Extended sends them.
  const page = `{"status":"OK","data":[{"id":200000000000000002,"time":${T0 + 2000},"takerId":2,"takerBuilderFee":"20","volume":"40000"},{"id":200000000000000001,"time":${T0 + 1000},"takerId":2,"takerBuilderFee":"1","volume":"2000"}]}`;
  const calls: string[] = [];
  const fetchFn = (async (url: string) => { calls.push(String(url)); return new Response(page, { status: 200 }); }) as unknown as typeof fetch;
  const run = await runDailyJob({ store: s, builderKey: 'k', live: true, paused: false, sender: fakeOk, fetchFn });
  check('job: runs end to end and pays', run.ok && run.accrual.credited === 2 && run.payouts.paid.length === 1, JSON.stringify(run.ok ? run.payouts.paid : run));
  check('job: lock released', (await s.get('ref:lock')) === null);
  const second = await runDailyJob({ store: s, builderKey: 'k', live: true, paused: false, sender: fakeOk, fetchFn });
  check('job: next day with the same trades adds nothing', second.ok && second.accrual.credited === 0 && second.payouts.paid.length === 0);
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
