"use client";

import { useQueries, useQuery } from "@tanstack/react-query";
import { Plus, Trophy } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { getContract } from "thirdweb";
import { getOwnedNFTs } from "thirdweb/extensions/erc721";
import { useActiveAccount } from "thirdweb/react";

import { ContestCard } from "@/components/contest/ContestCard";
import type { GameScore } from "@/components/contest/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { boxes, chain, featuredContestIds } from "@/constants";
import { useBoxesContests } from "@/hooks/useBoxesContests";
import { client } from "@/providers/Thirdweb";

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map(i => (
        <Card key={i}>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-full mt-2" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-32 w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="text-center py-12">
      <Trophy className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
      <h3 className="text-lg font-semibold mb-2">No matching contests</h3>
      <p className="text-muted-foreground">{message}</p>
    </div>
  );
}

function getMatchupLabel(gameScore?: GameScore | null, gameId?: number) {
  if (!gameScore) {
    return gameId ? `Game ${gameId}` : "Game";
  }

  const homeLabel =
    gameScore.homeTeamAbbreviation || gameScore.homeTeamName || "Home";
  const awayLabel =
    gameScore.awayTeamAbbreviation || gameScore.awayTeamName || "Away";

  return `${awayLabel} @ ${homeLabel}`;
}

function formatGameDate(dateString?: string | null) {
  if (!dateString) {
    return "Date TBD";
  }

  const parsedDate = new Date(dateString);
  if (Number.isNaN(parsedDate.getTime())) {
    return "Date TBD";
  }

  return parsedDate.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function JoinContestContent() {
  const account = useActiveAccount();
  const { contests, isLoading, error } = useBoxesContests();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const tabParam = searchParams.get("tab");
  const activeTab =
    tabParam === "open" ||
    tabParam === "closed" ||
    tabParam === "all" ||
    tabParam === "yours"
      ? tabParam
      : "open";
  const gameFilterParam = searchParams.get("gameId") ?? "all";
  const selectedGameId = gameFilterParam === "all" ? "all" : gameFilterParam;

  const boxesAddress = boxes[chain.id];
  const { data: ownedContestIds = [], isLoading: isLoadingOwnedContests } =
    useQuery({
      queryKey: ["owned-contests", account?.address],
      enabled: Boolean(account?.address && boxesAddress),
      queryFn: async () => {
        if (!account?.address || !boxesAddress) {
          return [];
        }

        const boxesContract = getContract({
          client,
          chain,
          address: boxesAddress,
        });

        const ownedNFTs = await getOwnedNFTs({
          contract: boxesContract,
          owner: account.address,
        });

        const ownedContestIdsSet = new Set<number>();

        ownedNFTs.forEach(nft => {
          const tokenId = Number(nft.id);
          if (!Number.isNaN(tokenId)) {
            ownedContestIdsSet.add(Math.floor(tokenId / 100));
          }
        });

        return Array.from(ownedContestIdsSet);
      },
      staleTime: 2 * 60 * 1000,
    });

  const gameIds = useMemo(() => {
    const unique = new Set<number>();
    contests.forEach(contest => unique.add(contest.gameId));
    return Array.from(unique).sort((a, b) => a - b);
  }, [contests]);

  const gameDetailsQueries = useQueries({
    queries: gameIds.map(gameId => ({
      queryKey: ["game-details", gameId],
      queryFn: async () => {
        const response = await fetch(`/api/games/${gameId}/details`);
        if (!response.ok) {
          return null;
        }
        return response.json() as Promise<{ date?: string }>;
      },
      enabled: gameIds.length > 0,
      staleTime: 5 * 60 * 1000,
    })),
  });

  const gameScoreQueries = useQueries({
    queries: gameIds.map(gameId => ({
      queryKey: ["game-score", gameId],
      queryFn: async () => {
        const response = await fetch(`/api/games/${gameId}/scores`);
        if (!response.ok) {
          return null;
        }
        return response.json() as Promise<GameScore>;
      },
      refetchInterval: 60000,
      enabled: gameIds.length > 0,
      staleTime: 60 * 1000,
    })),
  });

  const gameDetailsMap = useMemo(() => {
    const map = new Map<number, { date?: string } | null>();
    gameIds.forEach((gameId, index) => {
      const data = gameDetailsQueries[index]?.data ?? null;
      map.set(gameId, data);
    });
    return map;
  }, [gameDetailsQueries, gameIds]);

  const gameScoresMap = useMemo(() => {
    const map = new Map<number, GameScore | null>();
    gameIds.forEach((gameId, index) => {
      const data = gameScoreQueries[index]?.data ?? null;
      map.set(gameId, data);
    });
    return map;
  }, [gameIds, gameScoreQueries]);

  const gameOptions = useMemo(() => {
    return [...gameIds]
      .map(gameId => {
        const details = gameDetailsMap.get(gameId);
        const dateLabel = formatGameDate(details?.date);
        const matchupLabel = getMatchupLabel(gameScoresMap.get(gameId), gameId);
        const dateValue = details?.date
          ? new Date(details.date).getTime()
          : null;
        return {
          gameId,
          label: `${matchupLabel} • ${dateLabel}`,
          dateValue,
        };
      })
      .sort((a, b) => {
        if (a.dateValue === null && b.dateValue === null) {
          return b.gameId - a.gameId;
        }
        if (a.dateValue === null) {
          return 1;
        }
        if (b.dateValue === null) {
          return -1;
        }
        return b.dateValue - a.dateValue;
      });
  }, [gameDetailsMap, gameIds, gameScoresMap]);

  const filteredContests = useMemo(() => {
    if (selectedGameId === "all") {
      return contests;
    }
    return contests.filter(
      contest => contest.gameId.toString() === selectedGameId,
    );
  }, [contests, selectedGameId]);

  const openContests = useMemo(
    () =>
      filteredContests.filter(c => c.boxesCanBeClaimed && c.boxesClaimed < 100),
    [filteredContests],
  );
  const closedContests = useMemo(
    () =>
      filteredContests.filter(
        c => !c.boxesCanBeClaimed || c.boxesClaimed >= 100,
      ),
    [filteredContests],
  );
  const ownedContestIdSet = useMemo(
    () => new Set(ownedContestIds),
    [ownedContestIds],
  );
  const yoursContests = useMemo(
    () => filteredContests.filter(contest => ownedContestIdSet.has(contest.id)),
    [filteredContests, ownedContestIdSet],
  );

  const yoursCount = account?.address
    ? isLoadingOwnedContests
      ? "..."
      : yoursContests.length
    : 0;

  const featuredContests = useMemo(() => {
    if (featuredContestIds.length === 0) {
      return [];
    }

    const contestMap = new Map(
      filteredContests.map(contest => [contest.id, contest]),
    );
    return featuredContestIds
      .map(id => contestMap.get(id))
      .filter((contest): contest is (typeof contests)[number] =>
        Boolean(contest),
      );
  }, [filteredContests]);

  if (error) {
    return (
      <div className="min-h-screen bg-background">
        <main className="container mx-auto px-4 py-5 sm:py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-4 text-red-500">
              Error Loading Contests
            </h1>
            <p className="text-muted-foreground">{error.message}</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <main className="container mx-auto px-4 py-5 sm:py-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Squares
          </h1>
          <Button
            asChild
            className="min-h-[44px] gap-1.5 rounded-xl font-semibold"
          >
            <Link href="/contest/create">
              <Plus aria-hidden="true" />
              Create contest
            </Link>
          </Button>
        </div>

        {/* Loading State */}
        {isLoading && <LoadingSkeleton />}

        {/* Contests List */}
        {!isLoading && contests.length === 0 && (
          <EmptyState message="No contests have been created yet. Be the first!" />
        )}

        {!isLoading && contests.length > 0 && (
          <Tabs
            className="space-y-4"
            value={activeTab}
            onValueChange={value => {
              const nextParams = new URLSearchParams(searchParams);
              nextParams.set("tab", value);
              router.replace(`${pathname}?${nextParams.toString()}`, {
                scroll: false,
              });
            }}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <TabsList
                aria-label="Contest status"
                className="grid h-auto grid-cols-4 rounded-xl [&_button]:min-h-[44px] [&_button]:rounded-lg [&_button]:px-1 [&_button]:text-xs sm:[&_button]:px-4 sm:[&_button]:text-sm"
              >
                <TabsTrigger value="all">
                  All ({filteredContests.length})
                </TabsTrigger>
                <TabsTrigger value="open">
                  Open ({openContests.length})
                </TabsTrigger>
                <TabsTrigger value="yours">
                  Yours{account ? ` (${yoursCount})` : ""}
                </TabsTrigger>
                <TabsTrigger value="closed">
                  Locked ({closedContests.length})
                </TabsTrigger>
              </TabsList>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Select
                  value={selectedGameId}
                  onValueChange={value => {
                    const nextParams = new URLSearchParams(searchParams);
                    nextParams.set("gameId", value);
                    router.replace(`${pathname}?${nextParams.toString()}`, {
                      scroll: false,
                    });
                  }}
                >
                  <SelectTrigger
                    aria-label="Filter by game"
                    className="min-h-[44px] w-full min-w-0 bg-background sm:w-[220px]"
                  >
                    <SelectValue placeholder="All games" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All games</SelectItem>
                    {gameOptions.map(option => (
                      <SelectItem
                        key={option.gameId}
                        value={option.gameId.toString()}
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {activeTab === "all" && featuredContests.length > 0 && (
              <section className="rounded-xl border border-primary/20 bg-primary/5 p-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-semibold">
                      Featured Contests
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Hand-picked contests highlighted by the community.
                    </p>
                  </div>
                  <Badge variant="default">Featured</Badge>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {featuredContests.map(contest => (
                    <ContestCard
                      key={contest.id}
                      contest={contest}
                      gameStatus={gameScoresMap.get(contest.gameId)?.gameStatus}
                    />
                  ))}
                </div>
              </section>
            )}

            <TabsContent className="space-y-4" value="all">
              {filteredContests.length === 0 ? (
                <EmptyState message="No contests match that game filter." />
              ) : (
                filteredContests.map(contest => (
                  <ContestCard
                    key={contest.id}
                    contest={contest}
                    gameStatus={gameScoresMap.get(contest.gameId)?.gameStatus}
                  />
                ))
              )}
            </TabsContent>

            <TabsContent className="space-y-4" value="open">
              {openContests.length === 0 ? (
                <EmptyState message="No open contests available right now." />
              ) : (
                openContests.map(contest => (
                  <ContestCard
                    key={contest.id}
                    contest={contest}
                    gameStatus={gameScoresMap.get(contest.gameId)?.gameStatus}
                  />
                ))
              )}
            </TabsContent>

            <TabsContent className="space-y-4" value="yours">
              {!account?.address ? (
                <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
                  Log in above to see the grids you own boxes in.
                </p>
              ) : isLoadingOwnedContests ? (
                <LoadingSkeleton />
              ) : yoursContests.length === 0 ? (
                <EmptyState message="You haven't claimed any boxes yet." />
              ) : (
                yoursContests.map(contest => (
                  <ContestCard
                    key={contest.id}
                    contest={contest}
                    gameStatus={gameScoresMap.get(contest.gameId)?.gameStatus}
                  />
                ))
              )}
            </TabsContent>

            <TabsContent className="space-y-4" value="closed">
              {closedContests.length === 0 ? (
                <EmptyState message="No locked grids." />
              ) : (
                closedContests.map(contest => (
                  <ContestCard
                    key={contest.id}
                    contest={contest}
                    gameStatus={gameScoresMap.get(contest.gameId)?.gameStatus}
                  />
                ))
              )}
            </TabsContent>
          </Tabs>
        )}
      </main>
    </div>
  );
}

export default function JoinContestPage() {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <JoinContestContent />
    </Suspense>
  );
}
