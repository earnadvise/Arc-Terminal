# Security Policy

Thank you for helping keep ArcTerminalAI and its users safe.

## Supported version

Only the version running at https://arcterminalai.xyz (the `main` branch) is supported. Older commits and preview builds are not.

## How to report a vulnerability

Please report problems **privately**. Do not open a public issue or post details on social media before we have fixed the problem.

1. Use GitHub's private reporting: open the **Security** tab of this repository and choose **Report a vulnerability**, or go to
   https://github.com/earnadvise/Arc-Terminal/security/advisories/new
2. Include:
   - what the problem is and where it is (page, file or API route),
   - steps to reproduce it, or a short proof of concept,
   - the impact you think it has,
   - your contact details if you would like credit.

We aim to acknowledge a report within 5 working days and to keep you updated until it is resolved.

## What is in scope

- The web app at https://arcterminalai.xyz and the code in this repository
- Our server routes under `/api`, including the Extended proxy, prices, order book, and referral routes
- The ArcSafePay escrow contract on Arc Mainnet: `0xCA51920257DD503150F3eF9a3fE4a34B2176C866`
- Ways to steal or redirect user funds, forge or change another user's orders, read another user's keys, or abuse referral payouts

## What is out of scope

- Problems in third-party services we use, such as Extended, Circle, LI.FI, Vercel or Upstash. Please report those to the owner of that service.
- Findings that need a user's device or wallet to be already compromised
- Social engineering, phishing, spam, and denial-of-service or rate-limit testing
- Issues that only affect restricted regions, or reports based only on out-of-date browsers

## Good-faith research

If you act in good faith, avoid harming users, and do not access or change data that is not yours, we will not take action against you. Please stop and report as soon as you can show an issue, and do not use real users' funds or accounts for testing.

## Rewards

We do not run a formal bug bounty programme at this time. We are happy to credit researchers who report valid issues.

## Notes for users

- ArcTerminalAI is self-custodial: your wallet signs every action. Never share your seed phrase or private keys with anyone, including us.
- Perpetuals carry a high risk of loss.
