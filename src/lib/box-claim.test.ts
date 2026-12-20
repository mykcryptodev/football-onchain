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
