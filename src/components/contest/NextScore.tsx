import { useState } from "react";

import { Button } from "@/components/ui/button";
import { nextScores, type Score, squareAt } from "@/lib/squares-game";

import { DigitPair, useOwnerLabel } from "./SquaresBits";
import type { Contest, GameScore } from "./types";

interface NextScoreProps {
  contest: Contest;
  game: GameScore;
  score: Score;
  viewer?: string;
  ownerAt: (position: number | null) => string | null;
  onOpenSquare: (position: number) => void;
}

function Outcome({
  owner,
  viewer,
  children,
  onOpen,
}: {
  owner: string | null;
  viewer?: string;
  children: React.ReactNode;
  onOpen: () => void;
}) {
  const { isYou, label } = useOwnerLabel(owner, viewer);
  return (
    <li className="border-b last:border-b-0">
      <button
        className="flex min-h-13 w-full items-center gap-3 rounded-md py-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
        disabled={!owner}
        type="button"
        onClick={onOpen}
      >
        {children}
        <span
          className={`w-28 truncate text-right text-sm font-semibold ${isYou ? "text-primary" : "text-muted-foreground"}`}
        >
          {label}
        </span>
      </button>
    </li>
  );
}

export function NextScore({
  contest,
  game,
  score,
  viewer,
  ownerAt,
  onOpenSquare,
}: NextScoreProps) {
  const [showAll, setShowAll] = useState(false);
  const outcomes = nextScores(score).filter(({ common }) => showAll || common);

  return (
    <section aria-labelledby="next-score">
      <h2 className="text-lg font-semibold tracking-tight" id="next-score">
        If the next score is…
      </h2>
      <ul>
        {outcomes.map(({ team, label, points, score: next }) => {
          const position = squareAt(contest, next);
          const logo = team === "away" ? game.awayTeamLogo : game.homeTeamLogo;
          const name =
            team === "away"
              ? game.awayTeamAbbreviation
              : game.homeTeamAbbreviation;
          return (
            <Outcome
              key={`${team}-${points}`}
              owner={ownerAt(position)}
              viewer={viewer}
              onOpen={() => position !== null && onOpenSquare(position)}
            >
              <img
                alt=""
                className="size-7 object-contain dark:hidden"
                src={logo?.light}
              />
              <img
                alt=""
                className="hidden size-7 object-contain dark:block"
                src={logo?.dark ?? logo?.light}
              />
              <span className="min-w-0 flex-1 text-sm leading-tight">
                {name} {label}
              </span>
              <DigitPair game={game} score={next} />
            </Outcome>
          );
        })}
      </ul>
      <Button
        aria-expanded={showAll}
        className="mt-1 h-11 px-0 text-muted-foreground hover:bg-transparent"
        type="button"
        variant="ghost"
        onClick={() => setShowAll(value => !value)}
      >
        {showAll ? "Show fewer" : "Missed kicks, 2-point tries, safeties"}
      </Button>
    </section>
  );
}
