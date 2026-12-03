import { describe, it, expect } from "vitest";
import { Keypair, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { accountInstructions, batches, buildCleanupTx, summarize, feeLamports, type CleanupAccount } from "../lib/cleanupTx";

const owner = Keypair.generate().publicKey;
const acct = (amount: string, program: "token" | "token-2022" = "token"): CleanupAccount => ({
  pubkey: Keypair.generate().publicKey.toBase58(),
  mint: Keypair.generate().publicKey.toBase58(),
  amountRaw: amount,
  decimals: 6,
  lamports: 2_039_280,
  program,
});

describe("cleanup transactions", () => {
  it("empty account → close only", () => {
    const ixs = accountInstructions(owner, acct("0"));
    expect(ixs).toHaveLength(1);
    expect(ixs[0].programId.equals(TOKEN_PROGRAM_ID)).toBe(true);
  });
  it("balance → burn then close, refund to owner, right program", () => {
    const ixs = accountInstructions(owner, acct("12345", "token-2022"));
    expect(ixs).toHaveLength(2);
    expect(ixs.every((i) => i.programId.equals(TOKEN_2022_PROGRAM_ID))).toBe(true);
    // close: [account, destination, authority]
    expect(ixs[1].keys[1].pubkey.equals(owner)).toBe(true);
  });
  it("batches of 8", () => {
    expect(batches(Array.from({ length: 19 }, (_, i) => i)).map((b) => b.length)).toEqual([8, 8, 3]);
  });
  it("a full batch fits in one transaction", () => {
    const tx = buildCleanupTx(owner, Array.from({ length: 8 }, () => acct("999")), PublicKey.default.toBase58());
    expect(tx.serialize().length).toBeLessThanOrEqual(1232);
  });
  it("summary totals rent and fees", () => {
    const list = [acct("0"), acct("5"), acct("0")];
    const s = summarize(list);
    expect(s.rentLamports).toBe(3 * 2_039_280);
    expect(s.burned).toBe(1);
    expect(s.feeLamports).toBe(feeLamports(3));
    expect(s.netLamports).toBe(s.rentLamports - s.feeLamports);
  });
});
