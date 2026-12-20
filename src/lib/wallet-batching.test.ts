import { expect, test } from "bun:test";

import {
  claimErrorMessage,
  isUserRejection,
  supportsAtomicBatch,
} from "./wallet-batching";

test("only atomic-capable wallets batch", () => {
  expect(supportsAtomicBatch({ atomic: { status: "supported" } })).toBe(true);
  expect(supportsAtomicBatch({ atomic: { status: "ready" } })).toBe(true);
  expect(supportsAtomicBatch({ atomicBatch: { supported: true } })).toBe(true);
  // MetaMask-style responses that must NOT batch
  expect(supportsAtomicBatch({ atomic: { status: "unsupported" } })).toBe(
    false,
  );
  expect(supportsAtomicBatch({})).toBe(false);
  expect(supportsAtomicBatch({ paymasterService: { supported: true } })).toBe(
    false,
  );
  expect(supportsAtomicBatch({ message: "does not support EIP-5792" })).toBe(
    false,
  );
  expect(supportsAtomicBatch(undefined)).toBe(false);
});

test("user rejection is recognised and never retried", () => {
  expect(isUserRejection({ code: 4001 })).toBe(true);
  expect(isUserRejection(new Error("User rejected the request."))).toBe(true);
  expect(isUserRejection(new Error("execution reverted"))).toBe(false);
});

test("toasts explain the real problem", () => {
  expect(claimErrorMessage({ code: 4001 })).toBe(
    "Transaction cancelled in your wallet.",
  );
  expect(
    claimErrorMessage(new Error("ERC20: transfer amount exceeds balance")),
  ).toBe("Not enough funds in your wallet for this purchase.");
  expect(claimErrorMessage(new Error("boom\nstack"))).toBe(
    "Could not claim boxes: boom",
  );
});
