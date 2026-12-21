import {
  type BoxOwner,
  type Contest,
  type GameScore,
  PayoutStrategyType,
} from "@/components/contest/types";

import {
  getNetRewards,
  getQuartersOnlyPayouts,
  getScoreChangesPayouts,
} from "./payout-utils";

export type Score = { away: number; home: number };
type Board = Pick<Contest, "rows" | "cols" | "randomValuesSet">;
export type PrizePeriod = 1 | 2 | 3 | 4;

/** Rows are the home team's last digit, columns the away team's. */
export function squareAt(board: Board, score: Score): number | null {
  if (!board.randomValuesSet) return null;
  const row = board.rows.indexOf(score.home % 10);
  const col = board.cols.indexOf(score.away % 10);
  return row < 0 || col < 0 ? null : row * 10 + col;
}

/** The player holding a square, or null while the contest itself holds it. */
export function squareOwner(
  contestId: number,
  owners: BoxOwner[],
  position: number | null,
  unsoldOwners: string[],
): string | null {
  if (position === null) return null;
  const owner = owners.find(
    box => box.tokenId === contestId * 100 + position,
  )?.owner;
  if (!owner) return null;
  const unsold = unsoldOwners.some(
    address => address.toLowerCase() === owner.toLowerCase(),
  );
  return unsold ? null : owner;
}

export const isFinal = (game?: GameScore | null) =>
  game?.gameStatus === "Final";
export const isLive = (game?: GameScore | null) =>
  !!game?.gameStatus?.startsWith("Live") || game?.gameStatus === "Halftime";

/** The prize being played for. The 4th quarter and overtime decide the final. */
export function currentPrize(game?: GameScore | null): PrizePeriod | null {
  if (!isLive(game) || !game?.period) return null;
  return Math.min(game.period, 4) as PrizePeriod;
}

export function currentScore(game?: GameScore | null): Score | null {
  if (!isLive(game) && !isFinal(game)) return null;
  return game?.awayScore == null || game.homeScore == null
    ? null
    : { away: game.awayScore, home: game.homeScore };
}

/** Outcomes of the next score, most common first. */
export function nextScores(score: Score) {
  const scoring = [
    { label: "touchdown", points: 7, common: true },
    { label: "field goal", points: 3, common: true },
    { label: "touchdown, missed kick", points: 6, common: false },
    { label: "touchdown, 2-point try", points: 8, common: false },
    { label: "safety", points: 2, common: false },
  ];
  return scoring.flatMap(({ label, points, common }) =>
    (["away", "home"] as const).map(team => ({
      team,
      label,
      points,
      common,
      score: { ...score, [team]: score[team] + points },
    })),
  );
}

export type TimelineEvent = {
  id: string;
  kind: "prize" | "score";
  period: number;
  state: "past" | "now" | "next";
  clock?: string;
  text?: string;
  team?: string;
  score: Score | null;
  /** Prize in base units; null when it is unknown or this event pays nothing. */
  amount: number | null;
};

/** Every prize and score in the order it happens. */
export function buildTimeline(
  totalRewards: number,
  strategy: PayoutStrategyType,
  game?: GameScore | null,
): TimelineEvent[] {
  const net = getNetRewards(totalRewards);
  const plays = game?.scoringPlays ?? [];
  const final = isFinal(game);
  const now = currentPrize(game);
  const paysScores = strategy === PayoutStrategyType.SCORE_CHANGES;
  const quarters = paysScores
    ? getScoreChangesPayouts(net).quarters
    : getQuartersOnlyPayouts(net);
  const known = strategy !== PayoutStrategyType.UNKNOWN;
  const live = currentScore(game);

  const events: TimelineEvent[] = [];
  for (const period of [1, 2, 3, 4] as const) {
    for (const play of plays) {
      const inPeriod =
        period === 4 ? play.period.number >= 4 : play.period.number === period;
      if (!inPeriod) continue;
      events.push({
        id: play.id,
        kind: "score",
        period: play.period.number,
        state: "past",
        clock: play.clock.displayValue,
        text: play.text,
        team: play.team.abbreviation,
        score: { away: play.awayScore ?? 0, home: play.homeScore ?? 0 },
        // The split is only known once no more scores can happen.
        amount: paysScores && final ? (net * 0.5) / plays.length : null,
      });
    }
    const state =
      final || (now !== null && period < now)
        ? "past"
        : period === now
          ? "now"
          : "next";
    events.push({
      id: `prize-${period}`,
      kind: "prize",
      period,
      state,
      score:
        state === "next"
          ? null
          : state === "now" || period === 4
            ? live
            : (game?.periodScores?.[period - 1] ?? null),
      amount: known ? quarters[`q${period}`].amount : null,
    });
  }
  return events;
}

export const expectedPayouts = (events: TimelineEvent[]) =>
  events.filter(event => event.amount !== null).length;

/**
 * Grow or shrink a selection to `target` squares. Squares already chosen stay;
 * new ones are drawn at random from the open board.
 */
export function resizeSelection(
  selected: number[],
  open: number[],
  target: number,
  random: () => number = Math.random,
) {
  if (target <= selected.length) return selected.slice(0, Math.max(0, target));
  const pool = open.filter(position => !selected.includes(position));
  const next = [...selected];
  while (next.length < target && pool.length > 0) {
    next.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  return next;
}
