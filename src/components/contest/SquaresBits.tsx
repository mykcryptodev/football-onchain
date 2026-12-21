import { shortenAddress, shortenLargeNumber } from "thirdweb/utils";

import { useTokenInfo } from "@/hooks/useTokenInfo";
import { useUserProfile } from "@/hooks/useUserProfile";
import type { PrizePeriod, Score } from "@/lib/squares-game";

import type { GameScore } from "./types";

/** "You" for the viewer, otherwise the owner's name. */
export function useOwnerLabel(owner: string | null, viewer?: string) {
  const { profile } = useUserProfile(owner);
  if (!owner) return { isYou: false, label: "Nobody" };
  if (viewer && owner.toLowerCase() === viewer.toLowerCase()) {
    return { isYou: true, label: "You" };
  }
  return {
    isYou: false,
    label: profile?.name?.trim() || shortenAddress(owner),
  };
}

/** Formats prize amounts without a separate request per amount. */
export function usePrizeFormat(currency: string) {
  const { tokenInfo } = useTokenInfo(currency);
  return (amount: number) => {
    if (tokenInfo?.decimals == null) return "…";
    const value = Number((amount / 10 ** tokenInfo.decimals).toPrecision(4));
    return `${shortenLargeNumber(value)} ${tokenInfo.symbol}`;
  };
}

/** ESPN colors arrive without "#". Picks text that stays readable on them. */
export function teamPanel(color?: string) {
  const hex = color?.replace("#", "") ?? "";
  if (!/^[0-9a-f]{6}$/i.test(hex)) {
    return {
      isDark: true,
      style: { backgroundColor: "#1c3a2a", color: "#fff" },
    };
  }
  const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  const isDark = 0.299 * r + 0.587 * g + 0.114 * b < 140;
  return {
    isDark,
    style: { backgroundColor: `#${hex}`, color: isDark ? "#fff" : "#0b120d" },
  };
}

/** The last digit of each score, in team colors, away team first. */
export function DigitPair({
  score,
  game,
}: {
  score: Score;
  game: GameScore | null;
}) {
  const digit =
    "inline-flex size-7 items-center justify-center rounded-md border border-foreground/15 text-sm font-bold tabular-nums";
  return (
    <span className="inline-flex shrink-0 gap-1">
      <span className="sr-only">
        {game?.awayTeamAbbreviation ?? "Away"} {score.away % 10},{" "}
        {game?.homeTeamAbbreviation ?? "Home"} {score.home % 10}
      </span>
      <span
        aria-hidden
        className={digit}
        style={teamPanel(game?.awayTeamColor).style}
      >
        {score.away % 10}
      </span>
      <span
        aria-hidden
        className={digit}
        style={teamPanel(game?.homeTeamColor).style}
      >
        {score.home % 10}
      </span>
    </span>
  );
}

export const PRIZE_NAMES: Record<PrizePeriod, string> = {
  1: "the 1st quarter",
  2: "the first half",
  3: "the 3rd quarter",
  4: "the final",
};
