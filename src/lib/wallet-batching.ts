/**
 * EIP-5792 helpers for deciding whether a wallet can send an atomic batch
 * (approve + claim in one confirmation) on a given chain.
 */

type ChainCapabilities = Record<string, unknown> | undefined;

/**
 * True only when the wallet says it can execute calls atomically on this chain.
 * EIP-5792 v2 reports `atomic.status` ("supported" or "ready"; "ready" means the
 * wallet will upgrade the account on first use). Older wallets report
 * `atomicBatch.supported`. Anything else, including an error `message`, is a no.
 */
export function supportsAtomicBatch(capabilities: unknown): boolean {
  if (!capabilities || typeof capabilities !== "object") return false;
  const caps = capabilities as ChainCapabilities & { message?: unknown };
  if (caps?.message) return false;
  const atomic = caps?.atomic as { status?: unknown } | undefined;
  if (atomic && (atomic.status === "supported" || atomic.status === "ready")) {
    return true;
  }
  const legacy = caps?.atomicBatch as { supported?: unknown } | undefined;
  return legacy?.supported === true;
}

/** The user declined in the wallet; never retry a different way after this. */
export function isUserRejection(error: unknown): boolean {
  const e = error as { code?: unknown; message?: unknown; cause?: unknown };
  if (e?.code === 4001 || e?.code === "ACTION_REJECTED") return true;
  const text = `${String(e?.message ?? "")} ${String((e?.cause as { message?: unknown })?.message ?? "")}`;
  return /user (rejected|denied|cancel)|rejected the request|request rejected/i.test(
    text,
  );
}

/** Short, human error text for a toast. */
export function claimErrorMessage(error: unknown): string {
  if (isUserRejection(error)) return "Transaction cancelled in your wallet.";
  const raw = String(
    (error as { shortMessage?: unknown; message?: unknown })?.shortMessage ??
      (error as { message?: unknown })?.message ??
      "",
  );
  if (/exceeds balance|insufficient funds|insufficient balance/i.test(raw)) {
    return "Not enough funds in your wallet for this purchase.";
  }
  if (/exceeds allowance/i.test(raw))
    return "Token approval did not go through. Please try again.";
  const firstLine = raw.split("\n")[0].trim();
  return firstLine
    ? `Could not claim boxes: ${firstLine.slice(0, 160)}`
    : "Could not claim boxes. Please try again.";
}
