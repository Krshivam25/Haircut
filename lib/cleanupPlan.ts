import "server-only";
import { PublicKey } from "@solana/web3.js";
import { getTokenAccounts, connection } from "./tokenAccounts";
import { buildReport, type WalletReport } from "./report";
import { batches, buildCleanupTx, summarize, type CleanupAccount } from "./cleanupTx";

export interface CleanupCandidate extends CleanupAccount {
  symbol: string;
  name: string;
  imageUrl: string | null;
  kind: "empty" | "junk" | "leftover";
  /** pre-selected in the UI (never true for leftovers of known tokens) */
  preselect: boolean;
  valueUsd: number;
  reason: string;
}

/**
 * The only accounts Haircut will ever put in a cleanup transaction:
 *  - token accounts with a zero balance (close only), or
 *  - holdings Haircut labelled as junk (`cleanup: true`: worth < $0.01 or flagged NSFW).
 * The server decides this; the client's selection is only ever intersected with it.
 */
export async function cleanupCandidates(
  owner: string,
  report?: WalletReport,
): Promise<CleanupCandidate[]> {
  const [accounts, rep] = await Promise.all([getTokenAccounts(owner), report ?? buildReport(owner)]);
  const byMint = new Map(rep.holdings.map((h) => [h.mint, h]));
  const out: CleanupCandidate[] = [];
  for (const a of accounts) {
    if (!a.closable) continue;
    const h = byMint.get(a.mint);
    const empty = BigInt(a.amountRaw) === BigInt(0);
    if (!empty && !h?.label.cleanup) continue;
    out.push({
      pubkey: a.pubkey,
      mint: a.mint,
      amountRaw: a.amountRaw,
      decimals: a.decimals,
      lamports: a.lamports,
      program: a.program,
      symbol: h?.symbol || "",
      name: h?.name || "",
      imageUrl: h?.imageUrl ?? null,
      kind: empty ? "empty" : h?.known ? "leftover" : "junk",
      preselect: empty || !h?.known,
      valueUsd: h?.marketValueUsd ?? 0,
      reason: empty ? "Empty account: just holding your SOL deposit." : h!.label.reason,
    });
  }
  const rank = { empty: 0, junk: 1, leftover: 2 } as const;
  out.sort((x, y) => rank[x.kind] - rank[y.kind] || y.lamports - x.lamports);
  return out;
}

/** Build, simulate and return the unsigned cleanup transactions for the selected accounts. */
export async function buildCleanup(owner: string, selected: string[]) {
  const ownerPk = new PublicKey(owner);
  const allowed = await cleanupCandidates(owner);
  const pick = new Set(selected);
  let accounts: CleanupAccount[] = allowed.filter((c) => pick.has(c.pubkey));
  const rejected = selected.filter((s) => !allowed.some((c) => c.pubkey === s));

  const c = connection();
  const { blockhash, lastValidBlockHeight } = await c.getLatestBlockhash("confirmed");

  // Simulate each batch on mainnet; if a batch fails, retry its accounts one by one and drop failures.
  const ok: CleanupAccount[] = [];
  const dropped: { pubkey: string; error: string }[] = [];
  const simulate = async (group: CleanupAccount[]) => {
    const tx = buildCleanupTx(ownerPk, group, blockhash);
    const sim = await c.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true });
    return sim.value.err ? JSON.stringify(sim.value.err) : null;
  };
  for (const group of batches(accounts)) {
    const err = await simulate(group);
    if (!err) {
      ok.push(...group);
      continue;
    }
    for (const a of group) {
      const e = await simulate([a]);
      if (e) dropped.push({ pubkey: a.pubkey, error: e });
      else ok.push(a);
    }
  }
  accounts = ok;

  const txs = batches(accounts).map((g) =>
    Buffer.from(buildCleanupTx(ownerPk, g, blockhash).serialize()).toString("base64"),
  );
  return {
    transactions: txs,
    blockhash,
    lastValidBlockHeight,
    included: accounts.map((a) => a.pubkey),
    rejected,
    dropped,
    summary: summarize(accounts),
  };
}
