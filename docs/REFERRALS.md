# Referral program: launch checklist

Referrers earn 40% of the builder fee ArcTerminalAI receives on their referred users' trades (0.02% of trade value).
A daily job adds up new trades and pays referrers who reached $5, in USDC on Arc, from a dedicated payout wallet.

## 1. Storage
In Vercel: Storage, Create, Upstash Redis, connect it to this project. It adds its own variables
(`KV_REST_API_URL` and `KV_REST_API_TOKEN`, or the `UPSTASH_REDIS_REST_*` pair). Nothing else to configure.

## 2. Variables (Vercel, Production, never `NEXT_PUBLIC_`)
| Name | What |
|---|---|
| `EXTENDED_BUILDER_API_KEY` | Access key of the builder account. Read from the server only. |
| `CRON_SECRET` | Any long random string. Vercel sends it to the daily job. |
| `REFERRAL_PAYOUT_PRIVATE_KEY` | Private key of a NEW wallet used only for payouts. |
| `REFERRAL_PAYOUTS_LIVE` | Leave unset. Set to `true` only after the dry run looks right. |
| `REFERRAL_PAYOUTS_PAUSED` | Set to `true` to stop payouts at once. |
| `REFERRAL_DAILY_CAP_USDC` | Optional. Default 200. |

## 3. Dry run first
Payouts stay off until `REFERRAL_PAYOUTS_LIVE=true`. Until then the daily job still adds up rewards
and lists who it would pay, without sending anything. Open the job's result in Vercel, Logs, or call
`/api/referral/cron?dry=1` with the header `Authorization: Bearer <CRON_SECRET>`.
Compare the earned totals with the builder fees in your Extended balance.

## 4. Go live
Fund the payout wallet with a small amount of USDC on Arc (it also pays gas in USDC), then set
`REFERRAL_PAYOUTS_LIVE=true` and redeploy. Keep the balance small. A lost key can lose at most that balance.

## Limits
$100 per payout, $200 per day in total, one payout per referrer per day, minimum $5.

## Checking the engine
`bun scripts/referral-selftest.ts` runs the reward and payout checks against an in-memory store.
