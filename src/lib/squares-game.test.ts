import { expect, test } from "bun:test";

import {
  type GameScore,
  PayoutStrategyType,
  type ScoringPlay,
} from "@/components/contest/types";

import {
  buildTimeline,
  currentPrize,
  currentScore,
  expectedPayouts,
  nextScores,
  resizeSelection,
  squareAt,
  squareOwner,
} from "./squares-game";

// Contest 88 (Cowboys at Rams), digits as stored on Base
const board = {
  rows: [3, 6, 1, 5, 4, 7, 2, 0, 8, 9],
  cols: [7, 3, 8, 9, 2, 4, 1, 6, 0, 5],
  randomValuesSet: true,
};
const play = (
  id: string,
  period: number,
  awayScore: number,
  homeScore: number,
) =>
  ({
    id,
    period: { number: period },
    clock: { value: 0, displayValue: "1:00" },
    text: id,
    team: { abbreviation: "DAL" },
    awayScore,
    homeScore,
  }) as ScoringPlay;
const game = (overrides: Partial<GameScore>) => overrides as GameScore;

test("home digits pick the row and away digits the column", () => {
  expect(squareAt(board, { away: 13, home: 23 })).toBe(1);
  expect(squareAt(board, { away: 23, home: 30 })).toBe(71);
  expect(
    squareAt({ ...board, randomValuesSet: false }, { away: 0, home: 0 }),
  ).toBeNull();
});

test("squares still held by the contest have no player", () => {
  const owners = [
    { tokenId: 8801, owner: "0xAA", row: 0, col: 1 },
    { tokenId: 8802, owner: "0xC0", row: 0, col: 2 },
  ];
  expect(squareOwner(88, owners, 1, ["0xc0"])).toBe("0xAA");
  expect(squareOwner(88, owners, 2, ["0xc0"])).toBeNull();
  expect(squareOwner(88, owners, null, [])).toBeNull();
});

test("the 4th quarter and overtime both play for the final prize", () => {
  expect(currentPrize(game({ gameStatus: "Upcoming", period: null }))).toBe(
    null,
  );
  expect(currentPrize(game({ gameStatus: "Live · Q3", period: 3 }))).toBe(3);
  expect(currentPrize(game({ gameStatus: "Halftime", period: 2 }))).toBe(2);
  expect(currentPrize(game({ gameStatus: "Live · OT", period: 5 }))).toBe(4);
  expect(currentPrize(game({ gameStatus: "Final" }))).toBeNull();
});

test("canceled and upcoming games have no score to win on", () => {
  const scores = { awayScore: 0, homeScore: 0 };
  expect(currentScore(game({ gameStatus: "Canceled", ...scores }))).toBeNull();
  expect(currentScore(game({ gameStatus: "Upcoming", ...scores }))).toBeNull();
  expect(currentScore(game({ gameStatus: "Live · Q1", ...scores }))).toEqual({
    away: 0,
    home: 0,
  });
});

test("next scores add to one team only", () => {
  const options = nextScores({ away: 13, home: 23 });
  expect(options.filter(o => o.common).map(o => o.score)).toEqual([
    { away: 20, home: 23 },
    { away: 13, home: 30 },
    { away: 16, home: 23 },
    { away: 13, home: 26 },
  ]);
  expect(options).toHaveLength(10);
});

test("before kickoff the timeline is the four prizes", () => {
  const events = buildTimeline(1_000_000, PayoutStrategyType.QUARTERS_ONLY);
  expect(events.map(e => [e.state, e.amount])).toEqual([
    ["next", 147_000],
    ["next", 196_000],
    ["next", 147_000],
    ["next", 490_000],
  ]);
});

test("live scores interleave with quarters and have no amount yet", () => {
  const events = buildTimeline(
    1_000_000,
    PayoutStrategyType.SCORE_CHANGES,
    game({
      gameStatus: "Live · Q3",
      period: 3,
      awayScore: 13,
      homeScore: 10,
      periodScores: [
        { away: 0, home: 0 },
        { away: 13, home: 7 },
      ],
      scoringPlays: [play("a", 2, 13, 7), play("b", 3, 13, 10)],
    }),
  );
  expect(events.map(e => [e.id, e.state])).toEqual([
    ["prize-1", "past"],
    ["a", "past"],
    ["prize-2", "past"],
    ["b", "past"],
    ["prize-3", "now"],
    ["prize-4", "next"],
  ]);
  expect(events.find(e => e.id === "prize-2")?.score).toEqual({
    away: 13,
    home: 7,
  });
  expect(events.find(e => e.id === "prize-3")?.score).toEqual({
    away: 13,
    home: 10,
  });
  expect(events.find(e => e.id === "b")?.amount).toBeNull();
});

test("a final splits the score pool and lists overtime before the final", () => {
  const final = game({
    gameStatus: "Final",
    awayScore: 13,
    homeScore: 10,
    periodScores: Array(3).fill({ away: 10, home: 10 }),
    scoringPlays: [play("a", 1, 10, 10), play("ot", 5, 13, 10)],
  });
  const events = buildTimeline(
    1_000_000,
    PayoutStrategyType.SCORE_CHANGES,
    final,
  );
  expect(events.slice(-2).map(e => e.id)).toEqual(["ot", "prize-4"]);
  expect(events.find(e => e.id === "ot")?.amount).toBe(245_000);
  expect(expectedPayouts(events)).toBe(6);
  const total = events.reduce((sum, e) => sum + (e.amount ?? 0), 0);
  expect(Math.round(total)).toBe(980_000);
  // Quarters-only contests list scores but never pay them
  const quarters = buildTimeline(
    1_000_000,
    PayoutStrategyType.QUARTERS_ONLY,
    final,
  );
  expect(expectedPayouts(quarters)).toBe(4);
});

test("quick pick keeps hand-picked squares and only draws open ones", () => {
  const open = [3, 5, 8, 9];
  expect(resizeSelection([5], open, 3, () => 0)).toEqual([5, 3, 8]);
  expect(resizeSelection([5, 3, 8], open, 1)).toEqual([5]);
  expect(resizeSelection([], open, 100).sort()).toEqual(open);
  expect(resizeSelection([5], open, 0)).toEqual([]);
});
