import { ExternalLink, RefreshCw } from "lucide-react";
import { useActiveAccount } from "thirdweb/react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { chain } from "@/constants";
import { getPayoutStrategyType } from "@/lib/payout-utils";

import { Contest, PayoutStrategyType } from "./types";

interface ContestActionsProps {
  contest: Contest;
  onRequestRandomNumbers: () => Promise<void>;
  gameScore?: {
    qComplete: number;
    gameCompleted: boolean;
    requestInProgress: boolean;
  };
  onRefreshContestData: () => void;
  onProcessPayouts: () => void;
  onSyncScoresOnchain: () => Promise<void>;
  onFetchScoreChanges: () => Promise<void>;
  isRequestingRandomNumbers?: boolean;
  isRefreshingContestData: boolean;
  isProcessingPayouts?: boolean;
  isSyncingScoresOnchain?: boolean;
  isFetchingScoreChanges?: boolean;
}

export function ContestActions({
  contest,
  onRequestRandomNumbers,
  gameScore,

  onRefreshContestData,
  onProcessPayouts,
  onSyncScoresOnchain,
  onFetchScoreChanges,
  isRequestingRandomNumbers = false,
  isRefreshingContestData = false,
  isProcessingPayouts = false,
  isSyncingScoresOnchain = false,
  isFetchingScoreChanges = false,
}: ContestActionsProps) {
  const strategyType = getPayoutStrategyType(contest.payoutStrategy);
  const account = useActiveAccount();
  const paid = contest.payoutsPaid.totalPayoutsMade;
  const quarters = strategyType === PayoutStrategyType.QUARTERS_ONLY;
  const changes = strategyType === PayoutStrategyType.SCORE_CHANGES;
  const complete = quarters ? paid >= 4 : paid > 0;
  const period = gameScore?.qComplete ?? 0;
  const finalPeriod = period === 100 && !!gameScore?.gameCompleted;
  const available = finalPeriod
    ? 4
    : !gameScore?.gameCompleted && period <= 4
      ? Math.min(period, 3)
      : 0;
  const busy =
    isRequestingRandomNumbers ||
    isProcessingPayouts ||
    isSyncingScoresOnchain ||
    isFetchingScoreChanges;
  const locked =
    isRefreshingContestData ||
    !account ||
    busy ||
    !!gameScore?.requestInProgress;
  const creatorOnly =
    contest.boxesClaimed < 100 &&
    account?.address.toLowerCase() !== contest.creator.toLowerCase();
  const canPay = quarters ? available > paid : changes ? finalPeriod : true;
  const hash = contest.payoutTransactionHash;
  const explorer =
    chain.id === 84532
      ? "https://sepolia.basescan.org"
      : "https://basescan.org";

  return (
    <Card>
      <CardHeader className="p-4 sm:p-6">
        <CardTitle>
          {complete
            ? "Payouts processed"
            : !contest.randomValuesSet
              ? "Board setup"
              : "Scores & payouts"}
        </CardTitle>
        <p className="text-sm text-muted-foreground" role="status">
          {contest.boxesClaimed}/100 squares claimed · {paid}{" "}
          {paid === 1 ? "payout" : "payouts"} recorded
        </p>
      </CardHeader>
      <CardContent className="space-y-4 px-4 pb-4 sm:px-6 sm:pb-6">
        {!complete && (
          <>
            {!contest.randomValuesSet ? (
              contest.boxesCanBeClaimed ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Requesting random numbers closes entries and requires a
                    wallet fee. Only the creator can do this before sellout.
                  </p>
                  <Button
                    className="min-h-11 w-full"
                    disabled={
                      busy || !account || creatorOnly || isRefreshingContestData
                    }
                    onClick={onRequestRandomNumbers}
                  >
                    {isRequestingRandomNumbers
                      ? "Requesting…"
                      : "Request random numbers"}
                  </Button>
                </div>
              ) : (
                <p className="text-sm">
                  Entries are closed. Numbers are not set. Check the contest for
                  board status.
                </p>
              )
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground" role="status">
                  {gameScore?.requestInProgress
                    ? "Score update in progress. Wait for it to finish before submitting another request."
                    : !gameScore
                      ? "Checking scores on Base. Refresh if this takes longer than expected."
                      : finalPeriod
                        ? changes
                          ? "Final score confirmed. Fetch any missing scoring plays before paying winners."
                          : "Final score confirmed on Base. Check the winners before processing payouts."
                        : changes
                          ? "Sync the final score before fetching score changes and paying winners."
                          : canPay
                            ? "Check the scores on the contest board before paying winners."
                            : "Sync scores after the next quarter or the final whistle to unlock payouts."}
                </p>

                {!finalPeriod && (
                  <Button
                    className="min-h-11 w-full"
                    disabled={locked}
                    variant={canPay ? "outline" : "default"}
                    onClick={onSyncScoresOnchain}
                  >
                    {isSyncingScoresOnchain
                      ? "Syncing…"
                      : "Sync scores onchain"}
                  </Button>
                )}
                {changes && finalPeriod && (
                  <Button
                    className="min-h-11 w-full"
                    disabled={locked}
                    variant="outline"
                    onClick={onFetchScoreChanges}
                  >
                    {isFetchingScoreChanges
                      ? "Fetching…"
                      : "Fetch score changes"}
                  </Button>
                )}
                {canPay && (
                  <Button
                    className="min-h-11 w-full whitespace-normal"
                    disabled={locked}
                    onClick={onProcessPayouts}
                  >
                    {isProcessingPayouts
                      ? "Processing…"
                      : changes
                        ? "Process all payouts"
                        : "Process available payouts"}
                  </Button>
                )}
              </div>
            )}
            {!account && (
              <p className="text-sm text-muted-foreground">
                Connect your wallet to submit transactions.
              </p>
            )}
            <Button
              className="min-h-11 w-full whitespace-normal"
              disabled={busy || isRefreshingContestData}
              variant="outline"
              onClick={onRefreshContestData}
            >
              <RefreshCw
                className={isRefreshingContestData ? "animate-spin" : ""}
              />
              {isRefreshingContestData
                ? "Refreshing…"
                : "Refresh contest & scores"}
            </Button>
          </>
        )}
        {hash && (
          <Button
            asChild
            className="min-h-11 w-full whitespace-normal"
            variant="outline"
          >
            <a
              href={`${explorer}/tx/${hash}`}
              rel="noopener noreferrer"
              target="_blank"
            >
              View payout transaction <ExternalLink />
            </a>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
