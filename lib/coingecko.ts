import "server-only";
import { LRUCache } from "lru-cache";

/**
 * Thin server-side CoinGecko Pro API client with an in-memory TTL cache.
 * The API key is read from the environment and never leaves the server.
 */
const BASE = "https://pro-api.coingecko.com/api/v3";

const cache = new LRUCache<string, { v: unknown }>({ max: 5000 });
const inflight = new Map<string, Promise<unknown>>();

export class CoinGeckoError extends Error {
  constructor(
    public status: number,
    public path: string,
    message: string,
  ) {
    super(message);
  }
}

export async function cg<T>(path: string, ttlMs: number): Promise<T> {
  const hit = cache.get(path);
  if (hit) return hit.v as T;
  const pending = inflight.get(path);
  if (pending) return pending as Promise<T>;

  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set (see .env.example)");

  const p = (async () => {
    const res = await fetch(BASE + path, {
      headers: { "x-cg-pro-api-key": key, accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new CoinGeckoError(res.status, path, body.slice(0, 300));
    }
    const json = (await res.json()) as T;
    cache.set(path, { v: json }, { ttl: ttlMs });
    return json;
  })();
  inflight.set(path, p);
  try {
    return await p;
  } finally {
    inflight.delete(path);
  }
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/* ---------- Wallet balances ---------- */

export interface CgBalance {
  network: string;
  address: string;
  token_type: string;
  name: string;
  symbol: string;
  decimals: number;
  coingecko_coin_id: string | null;
  balance: string;
  price_usd: string | null;
  value_usd: string | null;
  h24_price_change_percentage: string | null;
  total_reserve_in_usd: string | null;
}

interface BalancesResponse {
  data: {
    attributes: {
      total_value_usd: string;
      balances: CgBalance[];
    };
  };
}

export async function walletBalances(address: string): Promise<CgBalance[]> {
  const r = await cg<BalancesResponse>(
    `/onchain/wallets/${address}/balances?networks=solana`,
    MIN,
  );
  return r.data?.attributes?.balances ?? [];
}

/* ---------- Token market facts (multi) ---------- */

export interface CgTokenMarket {
  address: string;
  name: string;
  symbol: string;
  price_usd: string | null;
  total_reserve_in_usd: string | null;
  last_trade_timestamp: string | null;
  image_url?: string | null;
  volume_usd?: { h24?: string };
}

interface MultiResponse {
  data: { attributes: CgTokenMarket }[];
}

export async function tokensMarket(
  addresses: string[],
): Promise<Map<string, CgTokenMarket>> {
  const out = new Map<string, CgTokenMarket>();
  const chunks: string[][] = [];
  for (let i = 0; i < addresses.length; i += 30) chunks.push(addresses.slice(i, i + 30));
  await Promise.all(
    chunks.map(async (c) => {
      const r = await cg<MultiResponse>(
        `/onchain/networks/solana/tokens/multi/${c.join(",")}?include_inactive_source=true`,
        5 * MIN,
      );
      for (const d of r.data ?? []) out.set(d.attributes.address, d.attributes);
    }),
  );
  return out;
}

/* ---------- Token security / info ---------- */

export interface CgTokenInfo {
  address: string;
  gt_score: number | null;
  gt_verified: boolean | null;
  mint_authority: string | null; // "yes" | "no"
  freeze_authority: string | null; // "yes" | "no"
  is_honeypot: string | null; // "yes" | "no" | "unknown"
  is_nsfw: boolean | null;
  developer_holding_percentage: string | null;
  holders?: {
    count?: number;
    distribution_percentage?: { top_10?: string };
  };
}

export async function tokenInfo(address: string): Promise<CgTokenInfo | null> {
  try {
    const r = await cg<{ data: { attributes: CgTokenInfo } }>(
      `/onchain/networks/solana/tokens/${address}/info`,
      10 * MIN,
    );
    return r.data?.attributes ?? null;
  } catch (e) {
    if (e instanceof CoinGeckoError && e.status === 404) return null;
    throw e;
  }
}

/* ---------- Tokenized assets (RWA) ---------- */

export interface CgRwaListItem {
  id: string;
  symbol: string;
  name: string;
  asset_type: string;
}

export interface CgRwaToken {
  id: string;
  symbol: string;
  name: string;
  platforms: Record<string, string>;
  issuer_details?: { id: string; name: string };
}

export function rwaList(): Promise<CgRwaListItem[]> {
  return cg<CgRwaListItem[]>(`/rwas/list`, DAY);
}

export async function rwaTokens(id: string): Promise<CgRwaToken[]> {
  const r = await cg<{ tokens?: CgRwaToken[] }>(`/rwas/${id}?tokens=true`, DAY);
  return r.tokens ?? [];
}
