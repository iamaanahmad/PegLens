# PegLens

PegLens tells a Solana trader how much of their budget they can spend on a tokenized stock without breaking their premium limit.

Built for **Long Tail, a CoinGecko API Hackathon on Solana** (Trading and Financial Markets). Everything here was built from 1 Dec 2026.

## How it works

1. Pick a token (SPYx, AAPLx, MSFTx, GOOGLx, AMZNx), a USDC budget, and a max premium.
2. PegLens fetches the CoinGecko RWA aggregated price, then a real Jupiter quote for each ladder size ($100, $250, $500, $1,000, $2,000, and the budget).
3. It binary-searches between the last qualifying rung and the next, verifying every probe with a real quote. The max size is never interpolated.
4. If the full budget does not qualify, it shows a split plan and lets you create an in-app alert for the full budget.
5. Connect a wallet to swap the qualifying size through Jupiter. The transaction signature links to Solscan.

Reverse mode takes a size and returns the premium and all-in cost.

- premium = (Jupiter execution price at that size - CoinGecko RWA reference price) / RWA reference price
- effective price = USDC in / tokens out, from the Jupiter quote
- The qualify decision uses BigInt integer math on smallest units (`lib/sizing.ts`).

## Role of the CoinGecko API

- Reference price: `/rwas/list` and `/rwas/{id}?tokens=true&tokenized_market_data=true`. The RWA is matched by underlying symbol and confirmed by the Solana mint in its token list. This is the aggregated onchain tokenized market, not the underlying spot market.
- Risk panel: `/onchain/networks/solana/tokens/{mint}/pools`, `/info`, and `/onchain/networks/solana/pools/{pool}/trades` for liquidity, pool age, holders, concentration, and last trade.
- The key lives only in server routes (`app/api/coingecko`). The RWA reference is cached 30 seconds server-side.

## Solana use

Wallet Standard wallet connect, Jupiter swap transaction signed by the wallet, confirmation on mainnet, visible signature.

## Decisions worth knowing

- **Jupiter endpoint:** the PRD names `quote-api.jup.ag/v6`, which Jupiter retired. PegLens uses `https://lite-api.jup.ag/swap/v1` by default (configurable, optional API key) through a server proxy.
- **Stale threshold:** a reference older than 15 minutes (`STALE_RWA_SECONDS` in `lib/config.ts`) shows as stale and blocks execution.
- **All-in cost:** the effective price already contains premium, price impact, and route fees. The UI splits it into those parts, and they sum to the effective price. Network fees are not included.
- **Underlying share price:** CoinGecko's RWA endpoints do not provide it, so the UI says it is unavailable instead of inventing one.
- **Market status:** US regular hours, Mon-Fri 09:30-16:00 ET. Exchange holidays are not modelled.
- **Alerts:** localStorage, checked every 30 seconds while the page is open. No Telegram, email, or SMS.
- **TSLAx and NVDAx** are not included until their mints are verified.

## Run it

```
cp .env.example .env     # add COINGECKO_API_KEY
npm install
npm test
npm run dev
```

Deploy to Vercel and set `COINGECKO_API_KEY` (and `COINGECKO_API_BASE` if using a demo key) as environment variables. Use a dedicated `NEXT_PUBLIC_SOLANA_RPC` for reliable confirmation.

PegLens flags and explains. It never trades for you.
