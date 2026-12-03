# ArcTerminalAI

A USDC-native trading and money app on Arc. Trade perpetuals, swap, bridge, earn and send escrow payments from one screen, with your own wallet signing every action. We hold no user funds.

[![Live app](https://img.shields.io/badge/Web_App-arcterminalai.xyz-01C38E?style=for-the-badge)](https://arcterminalai.xyz)
[![X](https://img.shields.io/badge/Follow-@arcterminalai-0052FF?style=for-the-badge&logo=x)](https://x.com/arcterminalai)

Live: https://arcterminalai.xyz

## What it does

**Perpetuals (powered by Extended)**
- Trade perpetuals on Extended's order book. Orders are signed in your browser, and Extended fills them.
- Deposit USDC from Arc and withdraw back to Arc from inside the app.
- Market and limit orders, take profit and stop loss (when opening a position and on open positions), live positions and PnL, open orders, trade history, and a real order book and recent trades.
- Markets and prices are Extended's own, with leverage up to each market's maximum.
- Orders carry our builder code, so we earn a builder fee on volume routed through the app. The fee is part of the order you sign.

**Swap**
- Circle App Kit swaps for USDC, EURC and cirBTC on Arc.
- Other tokens are routed through the LI.FI aggregator. If no route exists, the app says so.

**Bridge**
- Circle App Kit fast transfers (CCTP) between Arc and Ethereum, Base, Arbitrum, Optimism, Polygon and Avalanche. Circle delivers the USDC on the destination chain, so no gas is needed there.

**Earn**
- Browse and use live USDC vaults on Arc through Circle's Earn kit. Yields come from the vaults themselves and can change.

**SafePay**
- Lock USDC in an onchain escrow for a receiver, then release or cancel it.

**Arc AI**
- A chat assistant for balances, open positions, market prices and swap commands. Every action is confirmed in your own wallet.

**Portfolio and History**
- One view of your wallet, your cross-chain USDC and your Extended account, plus a history of swaps and perps fills.
- Builder accounts also see a Builder Rewards panel.

**Referrals**
- Referrers earn 40% of our builder fee on their referrals' trades, tracked live and paid daily in USDC on Arc once they reach $5. Documentation: [docs/REFERRALS.md](docs/REFERRALS.md).

## Circle products used

- **USDC on Arc:** gas, collateral, payouts and the base asset of the app.
- **Circle App Kit:** bridging (CCTP fast transfers) and swaps.
- **Circle Earn kit:** yield vaults on Arc.
- **Unified balance kit:** cross-chain USDC balances.
- **EURC:** supported in swaps.

## Safety and regions

- Self-custodial. Your wallet signs every action, and your trading key is derived from your own signature and kept in your browser.
- Perpetuals are blocked for visitors from regions that Extended restricts (including the US, UK and Canada). Other features are available more widely.
- Perpetuals carry a high risk of loss. Nothing in this app is financial advice.

## Contracts (Arc Mainnet)

- **ArcSafePay (escrow):** [`0xCA51920257DD503150F3eF9a3fE4a34B2176C866`](https://explorer.arc.io/address/0xCA51920257DD503150F3eF9a3fE4a34B2176C866)

Perps are settled on Extended, so there is no perps contract of ours to audit.

## Development

Prerequisites: Node.js 20 or later.

```bash
git clone https://github.com/earnadvise/Arc-Terminal.git
cd Arc-Terminal
npm install
npm run dev
```

Open http://localhost:3000. To build for production, run `npm run build`.

### Environment variables

None are needed to run the app locally. The server features below read these. Never commit their values.

| Name | Purpose |
|---|---|
| `NEXT_PUBLIC_EXTENDED_BUILDER_ID` | Optional. Builder code used on perps orders (a default is built in). |
| `NEXT_PUBLIC_EXTENDED_BUILDER_FEE` | Optional. Builder fee rate on perps orders. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Redis storage for referrals (Upstash). The `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` names also work. |
| `EXTENDED_BUILDER_API_KEY` | Builder account key used by the daily referral job. Server only. |
| `CRON_SECRET` | Protects the daily referral job. Server only. |
| `REFERRAL_PAYOUT_PRIVATE_KEY` | Payout wallet for referral rewards. Server only, keep its balance small. |
| `REFERRAL_PAYOUTS_LIVE` | Set to `true` to send real payouts. Without it the job is a dry run. |
| `REFERRAL_PAYOUTS_PAUSED` | Set to `true` to stop all payouts. |
| `REFERRAL_DAILY_CAP_USDC` | Optional. Daily payout cap (default 200). |

The Extended proxy must run in a region Extended allows. On Vercel, set the Function Region accordingly.

## Tech stack

Next.js, React, TypeScript, ethers, Circle App Kit, Upstash Redis.
