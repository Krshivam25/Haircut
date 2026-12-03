import "server-only";
import { rwaList, rwaTokens, type CgRwaListItem } from "./coingecko";

/**
 * Counterfeit tokenized-asset detection (Haircut's own check).
 *
 * A holding "looks like" a tokenized stock/ETF/commodity when its symbol is an
 * underlying ticker plus a known issuer suffix (TSLAx, NVDAon, SPYb …) or its name
 * mentions an issuer. We then fetch that asset's official token list from
 * CoinGecko's RWA endpoint and compare the Solana mint.
 */
const SUFFIXES = ["on", "x", "b"];
const NAME_HINT = /xstock|ondo|tokenized|backed/i;

export interface CounterfeitResult {
  realName: string;
  realMint: string;
  issuer: string;
}

let bySymbol: Map<string, CgRwaListItem[]> | null = null;
let bySymbolAt = 0;

async function rwaIndex() {
  if (bySymbol && Date.now() - bySymbolAt < 24 * 3600_000) return bySymbol;
  const list = await rwaList();
  const m = new Map<string, CgRwaListItem[]>();
  for (const r of list) {
    const k = r.symbol.toLowerCase();
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(r);
  }
  bySymbol = m;
  bySymbolAt = Date.now();
  return m;
}

export function underlyingCandidates(symbol: string): string[] {
  const s = symbol.toLowerCase().trim();
  const out: string[] = [];
  for (const suf of SUFFIXES) {
    if (s.length > suf.length + 0 && s.endsWith(suf)) out.push(s.slice(0, -suf.length));
  }
  return out.filter((x) => x.length >= 1);
}

export async function checkCounterfeit(h: {
  mint: string;
  symbol: string;
  name: string;
}): Promise<CounterfeitResult | null> {
  const cands = underlyingCandidates(h.symbol);
  if (cands.length === 0 && !NAME_HINT.test(h.name)) return null;

  const idx = await rwaIndex();
  const sym = h.symbol.toLowerCase();
  for (const c of cands) {
    for (const asset of idx.get(c) ?? []) {
      const tokens = await rwaTokens(asset.id);
      const solana = tokens.filter((t) => t.platforms?.solana);
      if (solana.some((t) => t.platforms.solana === h.mint)) return null; // genuine
      // Only call it fake when it copies an official token's exact symbol or name.
      const copied = solana.find(
        (t) =>
          t.symbol.toLowerCase() === sym ||
          t.name.toLowerCase() === h.name.toLowerCase().trim(),
      );
      if (copied) {
        return {
          realName: copied.name,
          realMint: copied.platforms.solana,
          issuer: copied.issuer_details?.name ?? "the official issuer",
        };
      }
    }
  }
  return null;
}
