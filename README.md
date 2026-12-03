# Haircut

**Your Solana wallet says one number. The market pays another.**

**Live:** https://haircut-tau.vercel.app

Wallets value your tokens as *last price × balance*. That counts tokens nobody has traded in weeks, pools too thin to sell into, fake copies of real tokenized stocks, and airdropped junk. Haircut shows what your wallet could **actually sell for**, explains every problem token in plain English, and then cleans the junk out in one signed transaction, so the SOL locked as account rent comes back to you.

Built for **Long Tail: a CoinGecko API Hackathon on Solana** (Consumer Apps track).

<p>
  <img src="docs/screenshots/landing.jpg" width="200" alt="Landing page" />
  <img src="docs/screenshots/report.jpg" width="200" alt="Wallet report: listed value vs. sellable value" />
  <img src="docs/screenshots/details.jpg" width="200" alt="Token details with source endpoints" />
  <img src="docs/screenshots/cleanup.jpg" width="200" alt="Cleanup sheet: SOL you get back" />
</p>

---

## What it does

1. **Check any wallet.** Connect Phantom, Solflare, Backpack or any other Wallet Standard wallet, or paste an address to check it read-only.
2. **See the haircut.** "Wallet says $5.45 → you could actually sell for $4.35 (−20%)."
3. **Every token gets a plain-English status:**

   | Status | Meaning |
   |---|---|
   | **Fake** | Copies the name/symbol of a real tokenized stock (e.g. TSLAx) but isn't one of its official Solana mints |
   | **Dead** | No trades in over 7 days, or no money left in its pools; sellable value is $0 |
   | **Hard to sell** | Pools are so thin that selling would lose 20% or more to slippage |
   | **Risky** | Honeypot, dev can still mint or freeze, or a few wallets own most of the supply |
   | **Junk** | Worth less than a cent: safe to clear out |
   | **OK** | Sells close to the listed price |

   Tap any token to see the numbers behind its status and the exact CoinGecko endpoint and fields each one came from.
4. **Clean up and get SOL back.** Every token account holds ~0.002 SOL of rent. Haircut burns the junk balances and closes those accounts (plus any empty ones), shows exactly how much SOL you get back after fees, and you approve it in your own wallet. Swipe to confirm, then see the Solscan links.

## How the CoinGecko API is used

All calls go through the server (the API key never reaches the browser) with an in-memory cache and in-flight de-duplication.

| Endpoint | Used for | Cache |
|---|---|---|
| `GET /onchain/wallets/{address}/balances?networks=solana` | Every holding in the wallet: balance, `price_usd`, `value_usd`, and `total_reserve_in_usd` (liquidity behind the token). One call gives the "wallet says" number and the first-pass exit estimate. | 1 min |
| `GET /onchain/networks/solana/tokens/multi/{addresses}?include_inactive_source=true` | `last_trade_timestamp` to detect **dead** tokens (inactive pools included), plus token images | 5 min |
| `GET /onchain/networks/solana/tokens/{address}/info` | Safety checks for the top holdings: `is_honeypot`, `mint_authority`, `freeze_authority`, `developer_holding_percentage`, `holders.distribution_percentage.top_10`, `is_nsfw` | 10 min |
| `GET /rwas/list` | Catalogue of real-world assets, to spot holdings that *look* like tokenized stocks | 24 h |
| `GET /rwas/{id}?tokens=true` | The **official Solana mints** of that asset (`tokens[].platforms.solana`). A look-alike whose mint isn't on the list is flagged **Fake**. | 24 h |

**Exit value.** For each token, Haircut models selling the whole balance into its liquidity as a constant-product pool (half of `total_reserve_in_usd` on each side, 0.3% fee) and caps it at market value. Dead tokens and honeypots are worth $0. The wallet's haircut is the gap between the sum of market values and the sum of exit values.

Statuses, exit values and warnings are Haircut's own estimates built from CoinGecko data, not CoinGecko fields. Data by [CoinGecko API](https://www.coingecko.com/en/api).

## How Solana is used

- **Wallet connect:** `@solana/wallet-adapter-react` with Wallet Standard auto-detection. The page follows you when you switch accounts in your wallet.
- **Reading accounts:** `getParsedTokenAccountsByOwner` for both the **SPL Token** and **Token-2022** programs, to find every token account, including empty ones (which the balances API doesn't list), and the rent each one holds. Frozen accounts, wrapped SOL and Token-2022 accounts with withheld fees are never touched.
- **Building the cleanup:** for each selected account, `burnChecked` (only if it still holds tokens) then `closeAccount`, with rent sent back to the owner. Up to 8 accounts per **v0 versioned transaction**, with a compute-budget limit and a small priority fee.
- **Safety:**
  - The server re-reads the owner's accounts and only allows empty accounts or tokens Haircut labelled as junk. It never trusts the list sent by the browser.
  - Every transaction is run through `simulateTransaction` on mainnet before you see it; any account that fails is dropped.
  - Haircut never holds keys. You sign in your own wallet (`signAllTransactions`), then it sends and confirms on mainnet.

## Run it locally

Requires Node 20+ and a CoinGecko API key with access to the on-chain wallet endpoints.

```bash
git clone https://github.com/Krshivam25/Haircut.git
cd Haircut
npm install
cp .env.example .env.local   # then fill in your keys
npm run dev                  # http://localhost:3000
```

| Variable | What it is |
|---|---|
| `COINGECKO_API_KEY` | CoinGecko Pro API key (server-only) |
| `SOLANA_RPC_URL` | Mainnet RPC used by the server to read accounts and simulate transactions |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Mainnet RPC used by the browser to send signed transactions |

The public `api.mainnet-beta.solana.com` endpoint works but is rate-limited. A free Helius (or similar) RPC is recommended.

```bash
npm test         # unit tests: exit-value math, labels, counterfeit check, cleanup transactions
npm run build    # production build
```

**JSON API:** `GET /api/report/{address}` returns the full report. `GET /api/cleanup?owner={address}` lists cleanup candidates; `POST /api/cleanup` with `{ owner, accounts }` returns simulated, unsigned transactions.

## Project layout

```
app/page.tsx                 landing page: connect or paste an address
app/w/[address]/page.tsx     report page (streams while checking)
app/api/report/…             report JSON
app/api/cleanup/route.ts     cleanup candidates + transaction builder
lib/coingecko.ts             CoinGecko client with caching
lib/exitValue.ts             slippage-aware exit value
lib/labels.ts                Fake / Dead / Hard to sell / Risky / Junk rules
lib/counterfeit.ts           tokenized-stock look-alike check (RWA mints)
lib/report.ts                builds the wallet report
lib/tokenAccounts.ts         reads SPL + Token-2022 accounts
lib/cleanupPlan.ts           allow-list, batching and mainnet simulation
lib/cleanupTx.ts             burn + close instructions, v0 transactions
components/                  report view, cleanup sheet, wallet menu, UI kit
tests/                       vitest unit tests
```

## How it's different from a wallet viewer

A portfolio viewer repeats price × balance. Haircut questions that number: slippage-aware exit value, dead-token and fake-stock detection against official RWA mints, and an on-chain action (burn + close) that turns the junk it finds into SOL back in your wallet.

## Disclaimer

Estimates only, not financial advice. Burned tokens are gone for good. Review every transaction in your wallet before you sign.
