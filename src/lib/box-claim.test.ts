import { expect, test } from "bun:test";

import { claimValue } from "./box-claim";

test("partial purchases never quote or add a randomness fee", async () => {
  const unexpected = async () => {
    throw new Error("unexpected quote");
  };
  expect(await claimValue(98, 1, 0n, unexpected)).toBe(0n);
  expect(await claimValue(0, 99, 990n, unexpected)).toBe(990n);
});

test("token claims attach one ETH reserve when the purchase fills the grid", async () => {
  expect(await claimValue(99, 1, 0n, async () => 7n)).toBe(7n);
  expect(await claimValue(0, 100, 0n, async () => 7n)).toBe(7n);
});

test("native claims add the reserve to the price, not once per box", async () => {
  expect(await claimValue(95, 5, 50n, async () => 7n)).toBe(57n);
});

test("reserve label is short and human", async () => {
  const { formatReserve } = await import("./box-claim");
  expect(formatReserve(8297087051017n)).toBe("0.0000083 ETH");
  expect(formatReserve(8297087051017n, 3000)).toBe("0.0000083 ETH (~$0.02)");
  expect(formatReserve(1000000000n, 3000)).toBe("0.000000001 ETH (< $0.01)");
});
