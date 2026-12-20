"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { getContract } from "thirdweb";
import { useReadContract } from "thirdweb/react";

import {
  ContestActions,
  ContestHeader,
  ContestStats,
} from "@/components/contest";
import { Button } from "@/components/ui/button";
import { chain, contests } from "@/constants";
import { typedContestsAbi } from "@/constants/abis/contests";
import { useContestData } from "@/hooks/useContestData";
import { useFetchGameData } from "@/hooks/useFetchGameData";
import { useFetchScoreChanges } from "@/hooks/useFetchScoreChanges";
import { useProcessPayouts } from "@/hooks/useProcessPayouts";
import { useRandomNumbers } from "@/hooks/useRandomNumbers";
import { client } from "@/providers/Thirdweb";

export default function ContestAdminPage() {
  const params = useParams();
  const contestId = params.contestId as string;

  const {
    contest,
    gameScore,
    isLoading: loading,
    isRefreshing,
    refreshContestData,
    refreshGameScores,
  } = useContestData(contestId);

  const { handleRequestRandomNumbers, isLoading: isRequestingRandomNumbers } =
    useRandomNumbers();

  const {
    handleProcessPayouts: processPayouts,
    isLoading: isProcessingPayouts,
  } = useProcessPayouts();

  const { handleFetchGameData, isLoading: isSyncingScoresOnchain } =
    useFetchGameData();

  const {
    handleFetchScoreChanges: fetchScoreChanges,
    isLoading: isFetchingScoreChanges,
  } = useFetchScoreChanges();

  // The scoreboard maps both overtime and final to 4. Only the oracle
  // knows which payouts can actually be submitted.
  const { data: scores, refetch: refreshOracle } = useReadContract({
    contract: getContract({
      client,
      chain,
      address: contests[chain.id],
      abi: typedContestsAbi,
    }),
    method: "getGameScores",
    params: [BigInt(contest?.gameId ?? 0)],
    queryOptions: {
      enabled: !!contest?.randomValuesSet,
      refetchInterval: 15000,
    },
  });
  const [pending, setPending] = useState<
    "scores" | "changes" | "payout" | "refresh" | null
  >(null);
  const fail = (error: Error) => {
    setPending(null);
    toast.error(error.message || "Request failed. Please try again.", {
      id: "contest-admin",
    });
  };

  const handleProcessPayouts = async () => {
    if (!contest || pending) return;
    setPending("payout");
    try {
      await processPayouts(
        contest.id,
        async () => {
          setPending(null);
          toast.success("Payout transaction confirmed.", {
            id: "contest-admin",
          });
        },
        fail,
      );
    } catch (error) {
      fail(error as Error);
    }
  };

  const updateScores = async (kind: "scores" | "changes") => {
    if (!contest || pending) return;
    setPending(kind);
    const requested = () => {
      setPending(null);
      toast.success(
        "Request submitted. Allow a few minutes for scores to update.",
        { id: "contest-admin" },
      );
    };
    try {
      if (kind === "scores")
        await handleFetchGameData(
          contest.gameId,
          "quarter-scores",
          requested,
          fail,
        );
      else await fetchScoreChanges(contest.gameId, requested, fail);
    } catch (error) {
      fail(error as Error);
    }
  };

  const refresh = async () => {
    if (pending) return;
    setPending("refresh");
    try {
      await Promise.all([
        refreshContestData(),
        refreshGameScores(),
        contest?.randomValuesSet && refreshOracle(),
      ]);
      setPending(null);

      toast.info("Refresh finished.", { id: "contest-admin" });
    } catch (error) {
      fail(error as Error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <main className="mx-auto max-w-4xl px-4 py-5 sm:py-8">
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <p className="text-muted-foreground">Loading contest...</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (!contest) {
    return (
      <div className="min-h-screen bg-background">
        <main className="mx-auto max-w-4xl px-4 py-5 sm:py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold mb-4">Contest Not Found</h1>
            <p className="text-muted-foreground">
              The contest you&apos;re looking for doesn&apos;t exist.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-4xl px-4 py-5 sm:py-8">
        <div className="mb-4 flex items-center justify-between gap-2">
          <Button asChild className="h-11" size="sm" variant="outline">
            <Link href={`/contest/${contestId}`}>Back to contest</Link>
          </Button>
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Contest admin
          </span>
        </div>

        <ContestHeader
          adminView
          contest={contest}
          gameStatus={gameScore?.gameStatus}
        />

        <div className="mx-auto mb-6 max-w-xl">
          <ContestActions
            contest={contest}
            gameScore={scores}
            isProcessingPayouts={isProcessingPayouts || pending === "payout"}
            isRefreshingContestData={isRefreshing || pending === "refresh"}
            isRequestingRandomNumbers={isRequestingRandomNumbers}
            isFetchingScoreChanges={
              isFetchingScoreChanges || pending === "changes"
            }
            isSyncingScoresOnchain={
              isSyncingScoresOnchain || pending === "scores"
            }
            onFetchScoreChanges={() => updateScores("changes")}
            onProcessPayouts={handleProcessPayouts}
            onRefreshContestData={refresh}
            onSyncScoresOnchain={() => updateScores("scores")}
            onRequestRandomNumbers={() =>
              handleRequestRandomNumbers(parseInt(contestId))
                .then(() => {
                  toast.success(
                    "Request confirmed. Waiting for random numbers.",
                    { id: "contest-admin" },
                  );
                  void refreshContestData();
                })
                .catch(fail)
            }
          />
        </div>
        <ContestStats contest={contest} />
      </main>
    </div>
  );
}
