import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  getNetRewards,
  getPayoutStrategyType,
  getStrategyDisplayName,
} from "@/lib/payout-utils";
import {
  buildTimeline,
  expectedPayouts,
  isFinal,
  squareAt,
  type TimelineEvent,
} from "@/lib/squares-game";

import { useOwnerLabel, usePrizeFormat } from "./SquaresBits";
import { type Contest, type GameScore, PayoutStrategyType } from "./types";

interface PrizeTimelineProps {
  contest: Contest;
  game: GameScore | null;
  viewer?: string;
  ownerAt: (position: number | null) => string | null;
  onOpenSquare: (position: number) => void;
}

const LABELS: Record<number, { time: string; title: string; won: string }> = {
  1: { time: "1st", title: "End of the 1st quarter", won: "the 1st quarter" },
  2: { time: "Half", title: "Halftime", won: "the first half" },
  3: { time: "3rd", title: "End of the 3rd quarter", won: "the 3rd quarter" },
  4: { time: "Final", title: "Final score", won: "the final" },
};
const COLLAPSED_ROWS = 6;

/** Where a square sits on the board. */
function BoardLocator({ position }: { position: number }) {
  return (
    <svg aria-hidden className="size-11 shrink-0" viewBox="-2 -2 53 53">
      <defs>
        <pattern height="5" id="square-cells" patternUnits="userSpaceOnUse" width="5">
          <rect className="fill-foreground/15" height="4" rx=".6" width="4" />
        </pattern>
      </defs>
      <rect fill="url(#square-cells)" height="50" width="50" />
      <rect
        className="fill-primary"
        height="7"
        rx="1.4"
        width="7"
        x={(position % 10) * 5 - 1.5}
        y={Math.floor(position / 10) * 5 - 1.5}
      />
    </svg>
  );
}

function Row({
  event,
  game,
  paysScores,
  position,
  owner,
  viewer,
  amount,
  onOpen,
}: {
  event: TimelineEvent;
  game: GameScore | null;
  paysScores: boolean;
  position: number | null;
  owner: string | null;
  viewer?: string;
  amount: string | null;
  onOpen: () => void;
}) {
  const { isYou, label } = useOwnerLabel(owner, viewer);
  const isPrize = event.kind === "prize";
  const drawn = position !== null;
  const score = event.score && `${event.score.away}–${event.score.home}`;
  const labels = LABELS[event.period];
  const highlight = isYou && event.state !== "next";

  let title: string;
  let detail: string | undefined;
  if (!isPrize) {
    // Scores only have a winner when the contest pays for them
    title =
      paysScores && drawn
        ? `${label} hit on ${score}`
        : `${event.team} makes it ${score}`;
    // Drop the kicker note: "Corum 1 Yd Rush (McManus Kick)"
    detail = event.text?.replace(/\s*\([^)]*\)$/, "");
  } else if (event.state === "next" || !drawn || !score) {
    title = labels.title;
    detail = score ?? undefined;
  } else if (event.state === "now" && game?.gameStatus !== "Halftime") {
    title = labels.title;
    detail = owner
      ? `${isYou ? "You’re" : `${label} is`} holding it at ${score}`
      : `Nobody is holding it at ${score}`;
  } else {
    title = `${label} won ${labels.won}`;
    detail = score;
  }

  const showsSquare = drawn && (isPrize ? event.state !== "next" : paysScores);
  const period = event.period > 4 ? "OT" : `Q${event.period}`;

  return (
    <li className="relative">
      <button
        className="flex w-full items-start gap-3 rounded-lg py-2.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
        disabled={!owner || !showsSquare}
        type="button"
        onClick={onOpen}
      >
        <span className="w-10 shrink-0 pt-0.5 text-right text-xs leading-4 text-muted-foreground tabular-nums">
          {isPrize ? (
            labels.time
          ) : (
            <>
              {period}
              <br />
              {event.clock}
            </>
          )}
        </span>
        <span
          aria-hidden
          className={`relative z-[1] mt-1.5 size-3 shrink-0 rounded-full ring-4 ring-background ${
            highlight
              ? "bg-primary"
              : event.state === "now"
                ? "bg-foreground"
                : "bg-[color-mix(in_oklab,var(--muted-foreground)_45%,var(--background))]"
          }`}
        />
        <span className="min-w-0 flex-1">
          <span
            className={`block font-semibold leading-snug [overflow-wrap:anywhere] ${highlight ? "text-primary" : ""}`}
          >
            {title}
          </span>
          {detail && (
            <span className="block text-sm leading-snug text-muted-foreground">
              {detail}
            </span>
          )}
          {amount && (
            <span className="block text-sm font-semibold tabular-nums">
              {amount}
            </span>
          )}
        </span>
        {showsSquare && <BoardLocator position={position} />}
      </button>
    </li>
  );
}

export function PrizeTimeline({
  contest,
  game,
  viewer,
  ownerAt,
  onOpenSquare,
}: PrizeTimelineProps) {
  const [showAll, setShowAll] = useState(false);
  const format = usePrizeFormat(contest.boxCost.currency);
  const strategy = getPayoutStrategyType(contest.payoutStrategy);
  const paysScores = strategy === PayoutStrategyType.SCORE_CHANGES;
  const events = buildTimeline(contest.totalRewards, strategy, game);
  const final = isFinal(game);
  const started = final || events.some(event => event.state !== "next");

  // Reads forward before kickoff, then newest first like a feed
  const ordered = started ? [...events].reverse() : events;
  const past = ordered.filter(event => event.state === "past").length;
  const hidden = showAll ? 0 : Math.max(0, past - COLLAPSED_ROWS);
  const visible = hidden > 1 ? ordered.slice(0, -hidden) : ordered;

  const net = getNetRewards(contest.totalRewards);
  const sent = contest.payoutsPaid.totalPayoutsMade;
  const expected = expectedPayouts(events);

  return (
    <section aria-labelledby="prizes">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight" id="prizes">
          Prizes
        </h2>
        <span className="font-semibold tabular-nums">{format(net)}</span>
      </div>
      <p className="text-sm text-muted-foreground">
        {paysScores
          ? `${format(net / 2)} is split evenly across every score. The rest goes to the quarters. Prizes are sent after the game.`
          : strategy === PayoutStrategyType.QUARTERS_ONLY
            ? "Each quarter can be paid as soon as it ends."
            : `${getStrategyDisplayName(strategy)}. Prize amounts aren’t available for this contest.`}
      </p>

      {/* The line runs through the dot centers: w-10 + gap-3 + half of size-3 */}
      <ol className="relative mt-2 before:absolute before:bottom-4 before:left-[3.625rem] before:top-4 before:w-px before:-translate-x-1/2 before:bg-border">
        {visible.map(event => {
          const position = event.score && squareAt(contest, event.score);
          return (
            <Row
              key={event.id}
              amount={event.amount === null ? null : format(event.amount)}
              event={event}
              game={game}
              owner={ownerAt(position)}
              paysScores={paysScores}
              position={position}
              viewer={viewer}
              onOpen={() => position !== null && onOpenSquare(position)}
            />
          );
        })}
      </ol>
      {hidden > 1 && (
        <Button
          className="h-11 w-full"
          type="button"
          variant="secondary"
          onClick={() => setShowAll(true)}
        >
          Show {hidden} earlier
        </Button>
      )}

      {(sent > 0 || (final && contest.randomValuesSet)) && (
        <div className="mt-3 flex min-h-11 items-center justify-between gap-3 border-t pt-3 text-sm">
          <span>
            {sent === 0
              ? "Winners are final. Prizes haven’t been sent yet."
              : sent < expected
                ? `${sent} of ${expected} prizes sent so far.`
                : "All prizes have been sent."}
          </span>
          {sent === 0 ? (
            <Button asChild className="h-11 shrink-0">
              <Link href={`/contests/${contest.id}/admin`}>Send prizes</Link>
            </Button>
          ) : (
            <span className="shrink-0 font-semibold tabular-nums">
              {format(contest.payoutsPaid.totalAmountPaid)}
            </span>
          )}
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        After a 2% fee of {format(contest.totalRewards - net)}.
      </p>
    </section>
  );
}
