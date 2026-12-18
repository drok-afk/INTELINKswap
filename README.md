# InterlinkSwap

InterlinkSwap is a non-custodial swap app for BNB Smart Chain (BEP20, chain ID 56). It quotes and swaps through PancakeSwap V2. The site never holds funds and never asks for a seed phrase, mnemonic, or private key.

## What you can do

- The Swap tab opens on a fixed-rate desk. The published rate starts at **1 ITLG = 0.50 USDT** in both directions and can be changed from the owner panel. **BSC DEX** keeps the PancakeSwap V2 swap.
- On the fixed desk, press Swap. For ITLG → USDT, the site opens a swap view. The customer sends ITLG from their own InterLink wallet. The owner's saved ITLG receiving address stays censored and is not shown as text. The site does not pull ITLG, and it does not require an ITLG token contract. The next button is Cek Swap, which records the order. If the owner has not saved an ITLG receiving address, the desk says it is not ready for ITLG. For USDT → ITLG, the site asks you to connect your wallet and requests that wallet's connection permission. MetaMask, Trust Wallet, OKX Wallet, Rabby, and InterLink can connect. After the wallet is connected, type the amount. The quote follows the fixed rate. After the customer approves in the wallet, USDT BEP20 goes to the owner's USDT receiving address. The customer is not asked for a seed phrase, mnemonic, or private key. The owner's ITLG receiving address and USDT receiving address are not shown on the customer page.
- The owner panel is only at `/gate/intlink-owner`. It is not linked from the customer site. The first visit creates a password, stored as a scrypt hash, when no access code is configured. After that, the owner can change the rate and the USDT receiving address. The ITLG receiving address and the ITLG contract are optional. The desk opens once the rate and the USDT address are saved. The owner can also mark orders Selesai or Dibatalkan.
- A submitted desk order shows **Swap sedang diproses** / **Swap is being processed** with the reference, amounts, rate, and the customer's receiving wallet.
- The customer UI follows the browser language, with a header selector saved in this browser. Supported languages: Indonesian, English, Malay, Vietnamese, Thai, Chinese, Japanese, Korean, Spanish, Arabic, Portuguese, and Hindi. The owner panel stays Indonesian, with an English toggle.
- Connect an injected EIP-1193 wallet. The connect dialog discovers [EIP-6963](https://eips.ethereum.org/EIPS/eip-6963) providers and also lists ITLX Wallet, MetaMask, Trust Wallet, OKX Wallet, Rabby, and Other BEP20 Wallet.
- If ITLX Wallet (or any other wallet) injects a provider, including from an in-app browser, it can be used to sign. If it does not, paste the public `0x` address.
- Watch / recipient mode reads public balances and portfolio for that address and can set it as the swap recipient. It cannot sign or move funds.
- A connected wallet can send the swap output to a different public address. That address is the `to` argument of `swapExactETHForTokens`, `swapExactTokensForTokens`, or `swapExactTokensForETH`.
- Add any BEP20 token by contract address. Symbol, name, and decimals are read on-chain. If PancakeSwap V2 has no WBNB or USDT pool, the app says so.
- Markets shows BNB Chain TVL and 24h DEX volume from DefiLlama, and PancakeSwap pairs from DexScreener. If a source is down, that figure is marked unavailable.
- Pool reads PancakeSwap V2 reserves and the connected or watched wallet's LP balance.
- Perpetuals and staking are not connected. Those screens do not show APY, positions, or other placeholder numbers.

## Contracts

| Use | Address |
| --- | --- |
| PancakeSwap V2 Router | `0x10ED43C718714eb63d5aA57B78B54704E256024E` |
| PancakeSwap V2 Factory | `0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73` |
| WBNB | `0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c` |
| USDT (BEP20, 18 decimals) | `0x55d398326f99059fF775485246999027B3197955` |

Public RPCs, in order: an optional `VITE_BSC_RPC_URL`, then `https://bsc-dataseed.binance.org`, `https://bsc-dataseed1.defibit.io`, `https://bsc-dataseed1.ninicoin.io`, `https://bsc.publicnode.com`, and `https://1rpc.io/bnb`.

BNB ↔ WBNB uses the WBNB contract (`deposit` / `withdraw`) instead of a pool.

## Local development

```bash
npm install
npm test
npm run dev
```

Dev server: `http://127.0.0.1:5173`. It proxies `/api` to the Node server on port 4173.

Production build and server:

```bash
npm run build
npm start
```

`npm run build` typechecks the app and the server, then writes the static site to `dist/`. `npm start` serves that site and the `/api` routes. The desk data file defaults to `data/desk.json`. See `.env.example` for `PORT`, `DATA_PATH`, and the optional access-code variables. Do not commit that data file or put a seed phrase in the environment.

## Deploy on Cloudflare Workers (free plan, no card)

Cloudflare Workers Free does not ask for a credit card. Static files are free. The desk API runs in the Worker, and owner settings live in Workers KV so they survive restarts. A KV namespace is required. Without it, the password, rate, receiving addresses, and orders are not saved.

1. Create a free Cloudflare account at https://dash.cloudflare.com/sign-up if you do not have one. Stay on the Workers Free plan. Do not add a card.
2. Install dependencies and sign in to Wrangler from this folder:

```bash
npm install
npx wrangler login
```

3. Create the KV namespace. The command prints an id:

```bash
npx wrangler kv namespace create DESK
```

4. Open `wrangler.jsonc` and replace the placeholder `00000000000000000000000000000000` with that id. Leave the binding name `DESK`.
5. Optional: set a cookie secret that is at least 16 characters. If you skip this, the Worker writes a generated secret into KV on the first API request.

```bash
npx wrangler secret put SESSION_SECRET
```

Leave `OWNER_ACCESS_CODE` and `OWNER_ACCESS_CODE_HASH` unset so the first visit to `/gate/intlink-owner` creates the password. A hash made with the Node cost `N=16384` can exceed the free plan's 10 ms CPU limit and fail with Error 1102. Prefer first-visit setup on Workers.
6. Build and deploy:

```bash
npm run build
npx wrangler deploy
```

`npm run build:worker` builds the site and checks the Worker bundle without deploying.
7. Open the `workers.dev` URL Wrangler prints. Visit `/gate/intlink-owner` once to set the owner password, then save the rate and the two receiving addresses. The customer page reads `/api/public-config`, which returns only the rate and whether the desk is ready. It does not return those addresses.

Workers Free limits that matter here:

- 100,000 Worker requests per day. Requests for the HTML, JavaScript, and other static files do not count against that limit.
- 10 ms of CPU per Worker request. The Worker hashes the owner password with scrypt `N=4096`, `r=8`, `p=1`. The Node server keeps scrypt `N=16384`.
- KV on the free plan allows 100,000 reads and 1,000 writes per day, and one write per second to the same key. The whole desk is one KV key. Saving settings, creating an order, or changing an order status uses one write. A burst of orders can hit the one-write-per-second limit.
- KV is eventually consistent. A visitor can see the previous rate for up to about a minute after the owner saves. The owner panel shows the save response immediately.
- Two writes at the same moment can overwrite each other. There is no transaction.
- Failed logins are limited per Worker isolate, not across every Cloudflare location.
- The daily limits reset at 00:00 UTC.

Static Pages hosting alone does not run this API. Use the Workers steps above for the free desk.

## Deploy the Node server

`npm start` and `render.yaml` still run the same desk from a JSON file. That path is unchanged. Render's free web service may ask for a card, and its disk does not keep the JSON file across redeploys.

## Deploy on Cloudflare Pages

1. Push this repository to the Git host Cloudflare will read.
2. In Cloudflare Pages, create a project and connect the repository.
3. Set the framework preset to Vite, or enter the commands yourself:
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node.js version: `20` or newer
4. No environment variables are required. To prefer your own BSC endpoint, add `VITE_BSC_RPC_URL` as an HTTPS URL. Do not put a private key in an environment variable; the site cannot use one.
5. Deploy. `public/_redirects` is copied to `dist/_redirects` so client routes serve `index.html`. `public/_headers` is copied to `dist/_headers` and sets Content-Security-Policy, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and Permissions-Policy. The Node server sends the same headers. Static Pages hosting does not run the desk API. Use Cloudflare Workers, or `npm start` on a Node host, for orders and the owner panel.
6. Open the site. Connect a wallet and switch it to BNB Smart Chain when prompted, or paste a public ITLX / BEP20 address to watch it.

The content security policy allows the app's own assets plus the BSC RPCs, DexScreener, and DefiLlama listed above. Wallet traffic stays inside the injected provider and is not sent to those hosts as a key-export flow.

## Screenshots

After `npm run build`, with Chrome installed:

```bash
CHROME_PATH=/usr/bin/google-chrome npm run capture
```

The script serves `dist/` and writes mobile (390×844) and desktop (1280×800) images of the swap and markets screens, plus the connect dialog.
