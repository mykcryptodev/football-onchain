import { NextRequest, NextResponse } from "next/server";

import { squaresStatus } from "@/lib/squares-status";

const ESPN_BASE_URL =
  "https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary";

type ESPNCompetitor = {
  team?: {
    abbreviation?: string;
    displayName?: string;
    name?: string;
    color?: string;
    alternateColor?: string;
    logos?: { href: string; rel: string[] }[];
  };
};

const getTeamLogo = (team: ESPNCompetitor | undefined) => {
  const find = (variant: string) =>
    team?.team?.logos?.find(
      ({ rel }) => rel.length === 2 && rel.includes(variant),
    )?.href;
  return { light: find("default"), dark: find("dark") };
};

const isPatriotsTeam = (team: ESPNCompetitor | undefined) => {
  const abbreviation = team?.team?.abbreviation?.toLowerCase();
  const displayName = team?.team?.displayName?.toLowerCase();
  const name = team?.team?.name?.toLowerCase();
  return (
    abbreviation === "ne" ||
    displayName?.includes("patriots") ||
    name?.includes("patriots")
  );
};

const getTeamColor = (team: ESPNCompetitor | undefined) => {
  if (!team?.team) return undefined;
  if (isPatriotsTeam(team) && team.team.alternateColor) {
    return team.team.alternateColor;
  }
  return team.team.color;
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string }> },
) {
  try {
    const { gameId } = await params;

    if (!gameId) {
      return NextResponse.json(
        { error: "Game ID is required" },
        { status: 400 },
      );
    }

    // Fetch game data from ESPN API
    const response = await fetch(`${ESPN_BASE_URL}?event=${gameId}`, {
      next: { revalidate: 30 }, // revalidate every 30 seconds
    });

    if (!response.ok) {
      throw new Error("Failed to fetch game data from ESPN API");
    }

    const data = await response.json();

    if (data.Response === "Error") {
      throw new Error(`ESPN API error: ${data.Message}`);
    }

    // Extract teams and game status
    const teams = data.header.competitions[0].competitors;
    const homeTeam = teams.find(
      (team: { homeAway: string }) => team.homeAway === "home",
    );
    const awayTeam = teams.find(
      (team: { homeAway: string }) => team.homeAway === "away",
    );

    if (!homeTeam || !awayTeam) {
      throw new Error("Unable to find home or away team");
    }

    // Get game completion status
    const status = data.header.competitions[0].status;
    const gameStatus = squaresStatus(status);
    const gameCompleted = status.type.completed || false;
    // Overtime is still the 4th prize in progress, never a final.
    const qComplete = gameCompleted
      ? 100
      : Math.min((status.period || 1) - 1, 3);

    // Extract quarter scores
    const homeTeamScores = homeTeam.linescores || [];
    const awayTeamScores = awayTeam.linescores || [];

    // Calculate quarter scores
    const homeQ1 =
      qComplete < 1 ? 0 : parseInt(homeTeamScores[0]?.displayValue || 0);
    const homeQ2 =
      qComplete < 2 ? 0 : parseInt(homeTeamScores[1]?.displayValue || 0);
    const homeQ3 =
      qComplete < 3 ? 0 : parseInt(homeTeamScores[2]?.displayValue || 0);
    const homeF = qComplete < 100 ? 0 : parseInt(homeTeam.score || 0);

    const awayQ1 =
      qComplete < 1 ? 0 : parseInt(awayTeamScores[0]?.displayValue || 0);
    const awayQ2 =
      qComplete < 2 ? 0 : parseInt(awayTeamScores[1]?.displayValue || 0);
    const awayQ3 =
      qComplete < 3 ? 0 : parseInt(awayTeamScores[2]?.displayValue || 0);
    const awayF = qComplete < 100 ? 0 : parseInt(awayTeam.score || 0);

    // Calculate last digits for each quarter (cumulative scores)
    const homeQ1LastDigit =
      qComplete < 1 ? 0 : parseInt(homeQ1.toString().slice(-1));
    const homeQ2LastDigit =
      qComplete < 2 ? 0 : parseInt((homeQ1 + homeQ2).toString().slice(-1));
    const homeQ3LastDigit =
      qComplete < 3
        ? 0
        : parseInt((homeQ1 + homeQ2 + homeQ3).toString().slice(-1));
    const homeFLastDigit = parseInt(homeF.toString().slice(-1));

    const awayQ1LastDigit =
      qComplete < 1 ? 0 : parseInt(awayQ1.toString().slice(-1));
    const awayQ2LastDigit =
      qComplete < 2 ? 0 : parseInt((awayQ1 + awayQ2).toString().slice(-1));
    const awayQ3LastDigit =
      qComplete < 3
        ? 0
        : parseInt((awayQ1 + awayQ2 + awayQ3).toString().slice(-1));
    const awayFLastDigit = parseInt(awayF.toString().slice(-1));

    // Running score at the end of each finished quarter
    const started = status.type.state !== "pre";
    const points = (value: unknown) => parseInt(String(value ?? 0)) || 0;
    const periodScores = Array.from(
      { length: Math.min(qComplete, 3) },
      (_, period) => {
        const total = (lines: { displayValue?: string }[]) =>
          lines
            .slice(0, period + 1)
            .reduce((sum, line) => sum + points(line.displayValue), 0);
        return { away: total(awayTeamScores), home: total(homeTeamScores) };
      },
    );

    // Extract scoring plays
    const scoringPlays = data.scoringPlays || [];

    // Format the game score data
    const formattedGameScore = {
      id: parseInt(gameId),
      gameStatus,
      awayScore: started ? points(awayTeam.score) : null,
      homeScore: started ? points(homeTeam.score) : null,
      period: started && !gameCompleted ? (status.period ?? null) : null,
      clock: started && !gameCompleted ? (status.displayClock ?? null) : null,
      periodScores,
      awayTeamLogo: getTeamLogo(awayTeam),
      homeTeamLogo: getTeamLogo(homeTeam),
      homeQ1LastDigit,
      homeQ2LastDigit,
      homeQ3LastDigit,
      homeFLastDigit,
      awayQ1LastDigit,
      awayQ2LastDigit,
      awayQ3LastDigit,
      awayFLastDigit,
      qComplete: qComplete === 100 ? 4 : qComplete, // Convert 100 to 4 for final
      requestInProgress: false, // Always false since we're fetching directly
      homeTeamName:
        homeTeam.team?.displayName || homeTeam.team?.name || "Home Team",
      awayTeamName:
        awayTeam.team?.displayName || awayTeam.team?.name || "Away Team",
      homeTeamAbbreviation: homeTeam.team?.abbreviation,
      awayTeamAbbreviation: awayTeam.team?.abbreviation,
      homeTeamColor: getTeamColor(homeTeam),
      awayTeamColor: getTeamColor(awayTeam),
      scoringPlays: scoringPlays.map(
        (play: {
          id: string;
          text: string;
          type: { id: string; text: string; abbreviation: string };
          awayScore?: number;
          homeScore?: number;
          period: { number: number };
          clock: { value?: number; displayValue: string };
          team: {
            id: string;
            displayName: string;
            abbreviation: string;
            logo: string;
          };
          scoringType: {
            name: string;
            displayName: string;
            abbreviation: string;
          };
        }) => ({
          id: play.id,
          type: {
            id: play.type.id,
            text: play.type.text,
            abbreviation: play.type.abbreviation,
          },
          text: play.text,
          awayScore: play.awayScore,
          homeScore: play.homeScore,
          period: {
            number: play.period.number,
          },
          clock: {
            value: play.clock.value,
            displayValue: play.clock.displayValue,
          },
          team: {
            id: play.team.id,
            displayName: play.team.displayName,
            abbreviation: play.team.abbreviation,
            logo: play.team.logo,
          },
          scoringType: {
            name: play.scoringType.name,
            displayName: play.scoringType.displayName,
            abbreviation: play.scoringType.abbreviation,
          },
        }),
      ),
    };

    return NextResponse.json(formattedGameScore);
  } catch (error) {
    console.error("Error fetching game scores:", error);
    return NextResponse.json(
      { error: "Failed to fetch game scores" },
      { status: 500 },
    );
  }
}
