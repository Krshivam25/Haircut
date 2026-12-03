/**
 * Haircut's plain-English status labels. These are Haircut's own judgements,
 * built from CoinGecko / GeckoTerminal data, not CoinGecko fields.
 */
export type Status = "ok" | "hard_to_sell" | "fake" | "dead" | "spam" | "risky";

export interface HoldingFacts {
  symbol: string;
  name: string;
  marketValueUsd: number;
  totalReserveUsd: number;
  /** unix seconds of the last trade in any pool, null if unknown */
  lastTradeTs: number | null;
  /** Haircut % from the exit model, 0..1 */
  haircut: number;
  info?: {
    isHoneypot?: string | null;
    isNsfw?: boolean | null;
    freezeAuthority?: string | null;
    mintAuthority?: string | null;
    devHoldingPct?: number | null;
    top10Pct?: number | null;
    gtVerified?: boolean | null;
  } | null;
  counterfeit?: { realName: string; realMint: string; issuer: string } | null;
  /** a recognised token (listed on CoinGecko or GeckoTerminal-verified) */
  known?: boolean;
}

export interface Label {
  status: Status;
  /** one-line, jargon-free reason */
  reason: string;
  /** extra plain-language warnings (shown in details) */
  warnings: string[];
  /** worth nothing if sold right now */
  exitIsZero: boolean;
  /** candidate for burn + close in the cleanup tx */
  cleanup: boolean;
}

export const DEAD_AFTER_DAYS = 7;
export const SPAM_VALUE_USD = 0.01;
export const HARD_TO_SELL_HAIRCUT = 0.2;

const usd = (n: number) =>
  n >= 1 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : `$${n.toFixed(2)}`;

export function labelHolding(f: HoldingFacts, nowSec = Date.now() / 1000): Label {
  const warnings: string[] = [];
  const i = f.info ?? {};

  // Freeze/mint powers are normal for regulated, well-known tokens (e.g. USDC):
  // for those we mention it in the details but don't call the token risky.
  const softWarnings: string[] = [];
  if (i.freezeAuthority === "yes")
    (f.known ? softWarnings : warnings).push(
      f.known
        ? "The issuer can freeze this token (normal for regulated tokens like USDC)."
        : "The creator can still freeze this token in your wallet.",
    );
  if (i.mintAuthority === "yes")
    (f.known ? softWarnings : warnings).push(
      f.known
        ? "The issuer can create more of this token (normal for stablecoins)."
        : "The creator can still print more of this token.",
    );
  if (i.devHoldingPct != null && i.devHoldingPct >= 20)
    warnings.push(`The creator still holds ${i.devHoldingPct.toFixed(0)}% of all tokens.`);
  if (i.top10Pct != null && i.top10Pct >= 60)
    warnings.push(`10 wallets own ${i.top10Pct.toFixed(0)}% of the supply.`);

  // 1. Counterfeit tokenized asset
  if (f.counterfeit) {
    return {
      status: "fake",
      reason: `This is not the real ${f.counterfeit.realName}. It only copies the name.`,
      warnings: [
        `The genuine token is issued by ${f.counterfeit.issuer} (mint ${short(f.counterfeit.realMint)}).`,
        ...warnings,
      ],
      exitIsZero: false,
      cleanup: false,
    };
  }

  // 2. Honeypot: you can buy but not sell
  if (i.isHoneypot === "yes") {
    return {
      status: "risky",
      reason: "This token looks rigged so holders can't sell it.",
      warnings,
      exitIsZero: true,
      cleanup: false,
    };
  }

  // 3. Spam / dust
  if (i.isNsfw || f.marketValueUsd < SPAM_VALUE_USD) {
    return {
      status: "spam",
      reason: i.isNsfw
        ? "Flagged as junk. Safe to clear out and get your SOL deposit back."
        : f.known
          ? "Tiny leftover worth less than a cent. Clearing it gets your SOL deposit back."
          : "Worth less than a cent. Safe to clear out and get your SOL deposit back.",
      warnings,
      exitIsZero: true,
      cleanup: true,
    };
  }

  // 4. Dead: nobody has traded it recently / no liquidity
  const days = f.lastTradeTs ? (nowSec - f.lastTradeTs) / 86400 : null;
  if (!(f.totalReserveUsd > 0) || (days != null && days > DEAD_AFTER_DAYS)) {
    return {
      status: "dead",
      reason:
        days != null && days > DEAD_AFTER_DAYS
          ? `Nobody has traded this in ${Math.floor(days)} days. There's no one to sell to.`
          : "There's no money in its trading pools, so there's no one to sell to.",
      warnings,
      exitIsZero: true,
      cleanup: false,
    };
  }

  // 5. Hard to sell: big slippage
  if (f.haircut >= HARD_TO_SELL_HAIRCUT) {
    return {
      status: "hard_to_sell",
      reason: `Selling it all would cost you about ${Math.round(f.haircut * 100)}%. Only ${usd(
        f.totalReserveUsd,
      )} is available to trade against.`,
      warnings,
      exitIsZero: false,
      cleanup: false,
    };
  }

  // 6. Risky but sellable
  if (warnings.length > 0) {
    return { status: "risky", reason: warnings[0], warnings, exitIsZero: false, cleanup: false };
  }

  return {
    status: "ok",
    reason: "Easy to sell at close to the listed price.",
    warnings: softWarnings,
    exitIsZero: false,
    cleanup: false,
  };
}

export function short(addr: string) {
  return addr.length > 10 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr;
}
