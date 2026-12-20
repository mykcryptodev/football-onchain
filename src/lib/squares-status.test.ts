import { expect, test } from "bun:test";

import { squaresStatus } from "./squares-status";

test("pregame and unknown feeds do not imply a final", () => {
  expect(squaresStatus()).toBeUndefined();
  expect(squaresStatus({ type: { state: "pre" } })).toBe("Upcoming");
});
test("quarter, halftime and OT remain live until completion", () => {
  expect(squaresStatus({ period: 2, type: { state: "in" } })).toBe("Live · Q2");
  expect(
    squaresStatus({
      period: 2,
      type: { state: "in", name: "STATUS_HALFTIME" },
    }),
  ).toBe("Halftime");
  expect(squaresStatus({ period: 5, type: { state: "in" } })).toBe("Live · OT");
  expect(squaresStatus({ period: 5, type: { completed: true } })).toBe("Final");
});
test("postponements and cancellations do not appear as final", () => {
  expect(squaresStatus({ type: { name: "STATUS_POSTPONED" } })).toBe(
    "Postponed",
  );
  expect(
    squaresStatus({ type: { name: "STATUS_CANCELED", completed: true } }),
  ).toBe("Canceled");
});
