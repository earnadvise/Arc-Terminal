<h1 align="center">ArcTerminalAI</h1>

<p align="center">
  A USDC-native trading and money terminal on Arc.<br/>
  Perpetuals, swap, bridge, earn and escrow payments in one self-custodial app.
</p>

<p align="center">
  <a href="https://arcterminalai.xyz"><img alt="Live app" src="https://img.shields.io/badge/App-arcterminalai.xyz-01C38E?style=flat-square"></a>
  <a href="https://x.com/arcterminalai"><img alt="X" src="https://img.shields.io/badge/X-@arcterminalai-0052FF?style=flat-square&logo=x"></a>
  <img alt="Network" src="https://img.shields.io/badge/Network-Arc_Mainnet-0A786A?style=flat-square">
</p>

## Overview

ArcTerminalAI brings the main things a USDC user does on Arc into one screen. Every action is signed by the user's own wallet. ArcTerminalAI does not hold user funds and does not run a liquidity pool.

Live at **https://arcterminalai.xyz**

## Features

| Area | What you can do |
|---|---|
| **Perpetuals** | Trade perpetual markets on Extended's order book with market and limit orders, take profit and stop loss (including draggable lines on the chart), a full-screen chart mode, favourite markets, live positions and PnL, a live order book and trades, and full trade history. Margin is cross, as on Extended. Deposit USDC from Arc and withdraw back to Arc without leaving the app. |
| **Swap** | Swap USDC, EURC and cirBTC on Arc with Circle App Kit. Other tokens are routed through the LI.FI aggregator. |
| **Bridge** | Move USDC between Arc and Ethereum, Base, Arbitrum, Optimism, Polygon and Avalanche with Circle App Kit fast transfers (CCTP). |
| **Earn** | Browse and use live USDC vaults on Arc through Circle's Earn kit. |
| **SafePay** | Lock USDC in an onchain escrow for a receiver, then release or cancel it. |
| **Arc AI** | A chat assistant for balances, positions, market prices and swap commands. Every action is confirmed in the user's wallet. |
| **Portfolio** | One view of the wallet, cross-chain USDC and the trading account, with a history of swaps and fills. |
| **Referrals** | Invite links with daily USDC rewards. See the [program details](docs/REFERRALS.md). |

## How it works

- **Self-custody.** Users connect their own wallet. Transactions and orders are signed by that wallet, and the trading key is derived from the user's own signature and kept in the browser.
- **Liquidity from Extended.** Perpetual orders are placed on Extended's order book. Markets and prices shown in the app are Extended's.
- **Circle infrastructure.** USDC is used for gas, collateral and payouts on Arc. Bridging, swaps and yield use Circle App Kit and the Earn kit.
- **Builder model.** Orders carry a builder code, so the app earns a builder fee on routed volume. The fee is part of the order the user signs.

## Circle products used

- USDC on Arc
- Circle App Kit (bridge and swap, CCTP)
- Circle Earn kit
- Unified balance kit
- EURC

## Security and compliance

- Security reports: see [SECURITY.md](SECURITY.md).
- Perpetual trading is not available in regions restricted by Extended, including the United States, United Kingdom and Canada.
- Perpetuals carry a high risk of loss. Nothing in this app is financial advice.

## Contracts (Arc Mainnet)

| Contract | Address |
|---|---|
| ArcSafePay (escrow) | [`0xCA51920257DD503150F3eF9a3fE4a34B2176C866`](https://explorer.arc.io/address/0xCA51920257DD503150F3eF9a3fE4a34B2176C866) |

Perpetuals settle on Extended, so there is no perpetuals contract to audit in this repository.

## Getting started

Requires Node.js 20 or later.

```bash
git clone https://github.com/earnadvise/Arc-Terminal.git
cd Arc-Terminal
npm install
npm run dev
```

Open http://localhost:3000. Run `npm run build` for a production build.

## Tech stack

Next.js, React, TypeScript, ethers, Circle App Kit.

## Links

- App: https://arcterminalai.xyz
- X: https://x.com/arcterminalai
