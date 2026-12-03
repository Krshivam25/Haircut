/**
 * Haircut's exit-value estimate. This is Haircut's own model, not a CoinGecko field.
 *
 * We treat the token's total pool reserves (USD) as one constant-product pool
 * split 50/50 between the token and its quote asset, and ask: if you sold your
 * whole position at once, how many USD would come out?
 *
 *   out = Rq * x / (Rb + x) * (1 - fee)
 *
 * where Rb = Rq = reserveUsd / 2 and x = your position's market value in USD.
 * The result is capped at the market value and is 0 when there is no liquidity.
 */
export const DEFAULT_FEE = 0.003;

export function estimateExitUsd(
  marketValueUsd: number,
  totalReserveUsd: number,
  fee = DEFAULT_FEE,
): number {
  if (!(marketValueUsd > 0)) return 0;
  if (!(totalReserveUsd > 0)) return 0;
  const side = totalReserveUsd / 2;
  const out = ((side * marketValueUsd) / (side + marketValueUsd)) * (1 - fee);
  return Math.min(out, marketValueUsd);
}

/** Price impact (0..1) the sale would cause: share of value lost to slippage + fee. */
export function haircutPct(marketValueUsd: number, exitUsd: number): number {
  if (!(marketValueUsd > 0)) return 0;
  return Math.max(0, Math.min(1, 1 - exitUsd / marketValueUsd));
}
