# Week 14 — Liquidity Vault MVP

This week I made a small web app for my vault. It connect Phantom on Devnet, show vault and wallet balances, and lets user create a share account, deposit tokens and withdraw shares. I learned how wallet signing work in browser and why app need to check vault accounts before show share value. The app stops actions if it finds tokens outside the main vault account.

## Run the app

```sh
cd app
npm install
npm run dev
```

Use Phantom on Solana Devnet. The wallet needs devnet SOL for fees and TOKEN_A for deposit. If public RPC is slow, create `app/.env.local` with `VITE_RPC_URL` set to a Devnet RPC endpoint.

## Checks

```sh
npm test
npm run build
```
