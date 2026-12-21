import type { PrizePeriod, Score } from "@/lib/squares-game";

import { PRIZE_NAMES, useOwnerLabel } from "./SquaresBits";
import type { GameScore } from "./types";

interface WinningNowProps {
  game: GameScore;
  score: Score;
  period: PrizePeriod;
  owner: string | null;
  viewer?: string;
  /** Formatted prize, when the contest's payout split is known. */
  prize: string | null;
  /** Formatted total the viewer won across a finished game. */
  viewerTotal?: string | null;
  onOpen?: () => void;
}

/** Who holds the square for the prize in play, or who won a finished game. */
export function WinningNow({
  game,
  score,
  period,
  owner,
  viewer,
  prize,
  viewerTotal,
  onOpen,
}: WinningNowProps) {
  const { isYou, label } = useOwnerLabel(owner, viewer);
  const final = game.gameStatus === "Final";
  const settled = final || game.gameStatus === "Halftime";
  const name = PRIZE_NAMES[period];

  const headline = !owner
    ? `Nobody has ${name}`
    : settled
      ? `${label} won ${name}`
      : isYou
        ? `You’re winning ${name}`
        : `${label} is winning ${name}`;
  const detail = !owner
    ? "This square didn’t sell. The squares that did share its prize."
    : viewerTotal
      ? `You won ${viewerTotal} across the game.`
      : prize && (settled ? prize : `${prize} if the score holds`);

  return (
    <button
      aria-live="polite"
      disabled={!owner}
      type="button"
      className={`-mx-4 flex w-[calc(100%+2rem)] items-center gap-4 px-4 py-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:mx-0 sm:mt-3 sm:w-full sm:rounded-3xl sm:px-6 ${
        isYou
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-foreground"
      }`}
      onClick={onOpen}
    >
      <span
        key={`${score.away % 10}-${score.home % 10}`}
        className={`selection-total flex size-16 shrink-0 items-center justify-center rounded-2xl text-2xl font-bold tabular-nums ${
          isYou
            ? "bg-primary-foreground text-primary"
            : "bg-background text-foreground"
        }`}
      >
        <span className="sr-only">Square </span>
        {score.away % 10}·{score.home % 10}
      </span>
      <span className="min-w-0">
        <span className="block text-xl font-bold leading-tight tracking-tight [overflow-wrap:anywhere]">
          {headline}
        </span>
        {detail && <span className="block text-sm">{detail}</span>}
      </span>
    </button>
  );
}
