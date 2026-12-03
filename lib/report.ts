import "server-only";
import { walletBalances, tokensMarket, tokenInfo, type CgTokenInfo } from "./coingecko";
import { estimateExitUsd, haircutPct } from "./exitValue";
import { labelHolding, type Label } from "./labels";
import { checkCounterfeit } from "./counterfeit";

export interface HoldingReport {
  mint: string;
  symbol: string;
  name: string;
  balance: number;
  priceUsd: number;
  marketValueUsd: number;
  exitValueUsd: number;
  haircut: number;
  totalReserveUsd: number;
  lastTradeTs: number | null;
  imageUrl: string | null;
  /** listed on CoinGecko or GeckoTerminal-verified */
  known: boolean;
  label: Label;
  sources: { endpoint: string; fields: string[] }[];
}

export interface WalletReport {
  address: string;
  generatedAt: string;
  marketValueUsd: number;
  exitValueUsd: number;
  haircut: number;
  holdings: HoldingReport[];
  counts: Record<Label["status"], number>;
}

const num = (s: string | null | undefined) => {
  const n = s == null ? NaN : Number(s);
  return Number.isFinite(n) ? n : 0;
};

/** How many of the largest holdings get a full security check. */
const INFO_LIMIT = 25;
const SOL_ICON = "https://coin-images.coingecko.com/coins/images/4128/small/solana.png";

export async function buildReport(address: string): Promise<WalletReport> {
  const balances = (await walletBalances(address)).filter((b) => b.network === "solana");

  const base = balances.map((b) => ({
    mint: b.address,
    symbol: b.symbol ?? "",
    name: b.name ?? "",
    balance: num(b.balance),
    priceUsd: num(b.price_usd),
    marketValueUsd: num(b.value_usd),
    totalReserveUsd: num(b.total_reserve_in_usd),
    tokenType: b.token_type,
    coinId: b.coingecko_coin_id,
  }));
  base.sort((a, b) => b.marketValueUsd - a.marketValueUsd);

  // Last-trade timestamps (dead-token check) for everything above dust.
  const nonDust = base.filter((h) => h.marketValueUsd >= 0.01 && h.tokenType !== "native");
  const markets = await tokensMarket(nonDust.map((h) => h.mint));

  // Security info + counterfeit check for the largest holdings.
  const top = nonDust.slice(0, INFO_LIMIT);
  const infoEntries = await Promise.all(
    top.map(async (h) => [h.mint, await tokenInfo(h.mint).catch(() => null)] as const),
  );
  const infos = new Map<string, CgTokenInfo | null>(infoEntries);
  const fakeEntries = await Promise.all(
    top.map(async (h) => [h.mint, await checkCounterfeit(h).catch(() => null)] as const),
  );
  const fakes = new Map(fakeEntries);

  const holdings: HoldingReport[] = base.map((h) => {
    const m = markets.get(h.mint);
    const lastTradeTs = m?.last_trade_timestamp ? num(m.last_trade_timestamp) || null : null;
    const reserve = h.totalReserveUsd || num(m?.total_reserve_in_usd);
    const isNative = h.tokenType === "native";
    const est = isNative ? h.marketValueUsd : estimateExitUsd(h.marketValueUsd, reserve);
    const info = infos.get(h.mint);

    const label = isNative
      ? {
          status: "ok" as const,
          reason: "SOL can always be sold at the market price.",
          warnings: [],
          exitIsZero: false,
          cleanup: false,
        }
      : labelHolding({
          symbol: h.symbol,
          name: h.name,
          marketValueUsd: h.marketValueUsd,
          totalReserveUsd: reserve,
          lastTradeTs,
          haircut: haircutPct(h.marketValueUsd, est),
          info: info
            ? {
                isHoneypot: info.is_honeypot,
                isNsfw: info.is_nsfw,
                freezeAuthority: info.freeze_authority,
                mintAuthority: info.mint_authority,
                devHoldingPct: info.developer_holding_percentage
                  ? num(info.developer_holding_percentage)
                  : null,
                top10Pct: info.holders?.distribution_percentage?.top_10
                  ? num(info.holders.distribution_percentage.top_10)
                  : null,
                gtVerified: info.gt_verified,
              }
            : null,
          counterfeit: fakes.get(h.mint) ?? null,
          known: !!h.coinId || !!info?.gt_verified,
        });

    const exitValueUsd = label.exitIsZero ? 0 : est;
    const sources = [
      {
        endpoint: "/onchain/wallets/{address}/balances",
        fields: ["balance", "price_usd", "value_usd", "total_reserve_in_usd"],
      },
    ];
    if (m) sources.push({ endpoint: "/onchain/networks/solana/tokens/multi", fields: ["last_trade_timestamp"] });
    if (info)
      sources.push({
        endpoint: "/onchain/networks/solana/tokens/{address}/info",
        fields: ["is_honeypot", "freeze_authority", "mint_authority", "developer_holding_percentage", "holders"],
      });
    if (fakes.get(h.mint)) sources.push({ endpoint: "/rwas/{id}?tokens=true", fields: ["tokens[].platforms.solana"] });

    return {
      mint: h.mint,
      symbol: h.symbol,
      name: h.name,
      balance: h.balance,
      priceUsd: h.priceUsd,
      marketValueUsd: h.marketValueUsd,
      exitValueUsd,
      haircut: haircutPct(h.marketValueUsd, exitValueUsd),
      totalReserveUsd: reserve,
      lastTradeTs,
      imageUrl: h.tokenType === "native" ? SOL_ICON : (m?.image_url && !m.image_url.includes("missing") ? m.image_url : null),
      known: !!h.coinId || !!info?.gt_verified,
      label,
      sources,
    };
  });

  const marketValueUsd = holdings.reduce((s, h) => s + h.marketValueUsd, 0);
  const exitValueUsd = holdings.reduce((s, h) => s + h.exitValueUsd, 0);
  const counts = { ok: 0, hard_to_sell: 0, fake: 0, dead: 0, spam: 0, risky: 0 };
  for (const h of holdings) counts[h.label.status]++;

  return {
    address,
    generatedAt: new Date().toISOString(),
    marketValueUsd,
    exitValueUsd,
    haircut: haircutPct(marketValueUsd, exitValueUsd),
    holdings,
    counts,
  };
}
