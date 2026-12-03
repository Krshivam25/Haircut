import { describe, it, expect } from "vitest";
import { estimateExitUsd, haircutPct } from "../lib/exitValue";
import { labelHolding, type HoldingFacts } from "../lib/labels";

describe("estimateExitUsd", () => {
  it("is ~market value when the pool is deep", () => {
    const out = estimateExitUsd(100, 10_000_000);
    expect(out).toBeGreaterThan(99.6);
    expect(out).toBeLessThanOrEqual(100);
  });
  it("matches constant-product math for a thin pool", () => {
    // side = 500; out = 500*500/(500+500) * 0.997 = 249.25
    expect(estimateExitUsd(500, 1000)).toBeCloseTo(249.25, 2);
  });
  it("is 0 with no liquidity or no value", () => {
    expect(estimateExitUsd(100, 0)).toBe(0);
    expect(estimateExitUsd(0, 1000)).toBe(0);
  });
  it("haircutPct is bounded", () => {
    expect(haircutPct(100, 75)).toBeCloseTo(0.25);
    expect(haircutPct(0, 0)).toBe(0);
    expect(haircutPct(100, 200)).toBe(0);
  });
});

const now = 1_800_000_000;
const base: HoldingFacts = {
  symbol: "TKN",
  name: "Token",
  marketValueUsd: 100,
  totalReserveUsd: 1_000_000,
  lastTradeTs: now - 60,
  haircut: 0.01,
  info: null,
};

describe("labelHolding", () => {
  it("ok for a liquid, clean token", () => {
    expect(labelHolding(base, now).status).toBe("ok");
  });
  it("fake beats everything", () => {
    const l = labelHolding(
      { ...base, counterfeit: { realName: "Tesla xStock", realMint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", issuer: "xStocks" } },
      now,
    );
    expect(l.status).toBe("fake");
    expect(l.reason).toContain("Tesla xStock");
  });
  it("honeypot is risky and worth zero", () => {
    const l = labelHolding({ ...base, info: { isHoneypot: "yes" } }, now);
    expect(l.status).toBe("risky");
    expect(l.exitIsZero).toBe(true);
  });
  it("dust is spam and goes to cleanup", () => {
    const l = labelHolding({ ...base, marketValueUsd: 0.004 }, now);
    expect(l.status).toBe("spam");
    expect(l.cleanup).toBe(true);
  });
  it("no trades in 30 days is dead", () => {
    const l = labelHolding({ ...base, lastTradeTs: now - 30 * 86400 }, now);
    expect(l.status).toBe("dead");
    expect(l.reason).toContain("30 days");
  });
  it("no liquidity is dead", () => {
    expect(labelHolding({ ...base, totalReserveUsd: 0 }, now).status).toBe("dead");
  });
  it("big slippage is hard to sell", () => {
    expect(labelHolding({ ...base, haircut: 0.45 }, now).status).toBe("hard_to_sell");
  });
  it("freeze authority on a well-known token (USDC) is not risky", () => {
    const l = labelHolding({ ...base, known: true, info: { freezeAuthority: "yes" } }, now);
    expect(l.status).toBe("ok");
    expect(l.warnings[0]).toMatch(/normal/);
  });
  it("freeze authority makes it risky", () => {
    const l = labelHolding({ ...base, info: { freezeAuthority: "yes" } }, now);
    expect(l.status).toBe("risky");
    expect(l.reason).toMatch(/freeze/);
  });
});
