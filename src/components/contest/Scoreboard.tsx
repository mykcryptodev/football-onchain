import type { GameDetails } from "@/hooks/useGameDetails";
import { currentScore, isLive } from "@/lib/squares-game";

import { teamPanel } from "./SquaresBits";
import type { GameScore } from "./types";

interface ScoreboardProps {
  game: GameScore;
  details?: GameDetails | null;
}

const formatKickoff = (date: string) =>
  new Date(date).toLocaleString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

function broadcastNames(details?: GameDetails | null) {
  const all = details?.broadcasts ?? [];
  const tv = all.filter(({ type }) =>
    `${type.abbreviation} ${type.name}`.toLowerCase().includes("tv"),
  );
  const names = (tv.length ? tv : all).map(({ media }) => media.shortName);
  return [...new Set(names.filter(Boolean))].join(", ");
}

function Team({
  name,
  color,
  logo,
  points,
  side,
}: {
  name: string;
  color?: string;
  logo?: { light?: string; dark?: string };
  points: number | null;
  side: "away" | "home";
}) {
  const { style, isDark } = teamPanel(color);
  const src = isDark ? (logo?.dark ?? logo?.light) : logo?.light;
  const isAway = side === "away";
  return (
    <div
      style={style}
      className={`relative flex h-36 min-w-0 flex-col justify-end overflow-hidden px-4 pb-3 sm:h-44 sm:px-8 ${
        isAway ? "items-end text-right" : "items-start text-left"
      }`}
    >
      {src && (
        <img
          alt=""
          src={src}
          className={`pointer-events-none absolute top-1/2 size-[34vw] -translate-y-1/2 object-contain sm:size-48 ${
            points === null ? "" : "opacity-90"
          } ${isAway ? "-left-[11vw] sm:left-4" : "-right-[11vw] sm:right-4"}`}
        />
      )}
      {points === null ? (
        <span className="relative max-w-24 text-base font-bold min-[360px]:text-lg leading-tight sm:max-w-none sm:text-2xl">
          {name}
        </span>
      ) : (
        <>
          <span className="sr-only">
            {name} {points}
          </span>
          <span
            key={points}
            aria-hidden
            className="selection-total relative text-6xl font-extrabold leading-none tracking-tighter tabular-nums sm:text-8xl"
          >
            {points}
          </span>
        </>
      )}
    </div>
  );
}

export function Scoreboard({ game, details }: ScoreboardProps) {
  const score = currentScore(game);
  const live = isLive(game);
  const channel = broadcastNames(details);
  const status = game.gameStatus?.replace("Live · ", "") ?? "";
  // The clock means nothing between periods
  const clock = live && status !== "Halftime" ? game.clock : null;

  return (
    <section
      aria-label="Scoreboard"
      className="relative -mx-4 grid grid-cols-2 overflow-hidden sm:mx-0 sm:rounded-3xl"
    >
      <Team
        color={game.awayTeamColor}
        logo={game.awayTeamLogo}
        name={game.awayTeamName ?? "Away"}
        points={score?.away ?? null}
        side="away"
      />
      <Team
        color={game.homeTeamColor}
        logo={game.homeTeamLogo}
        name={game.homeTeamName ?? "Home"}
        points={score?.home ?? null}
        side="home"
      />
      <div className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-background px-3 py-1 text-sm font-semibold text-foreground tabular-nums">
        {live ? (
          <>
            <span className="size-2 rounded-full bg-red-500" />
            <span className="sr-only">Live</span>
            {status}
            {clock && <span>{clock}</span>}
          </>
        ) : status === "Upcoming" && details?.date ? (
          formatKickoff(details.date)
        ) : (
          status || "Kickoff time TBD"
        )}
        {channel && status !== "Final" && (
          <span className="font-normal text-muted-foreground">{channel}</span>
        )}
      </div>
    </section>
  );
}
