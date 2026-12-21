"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ZERO_ADDRESS } from "thirdweb";
import { useActiveAccount } from "thirdweb/react";

import {
  AddMiniAppDialog,
  BoxOwnersSection,
  CommentSection,
  ContestHeader,
  ContestStats,
  FootballGrid,
  NextScore,
  PrizeTimeline,
  QuickPick,
  Scoreboard,
  usePrizeFormat,
  UserProfileModal,
  WinningNow,
} from "@/components/contest";
import { chain, contests } from "@/constants";
import { isMiniAppAdded } from "@/hooks/useAddMiniApp";
import { useBoxListings } from "@/hooks/useBoxListings";
import { useClaimBoxes } from "@/hooks/useClaimBoxes";
import { useContestData } from "@/hooks/useContestData";
import { useFarcasterContext } from "@/hooks/useFarcasterContext";
import { useGameDetails } from "@/hooks/useGameDetails";
import { getPayoutStrategyType } from "@/lib/payout-utils";
import {
  buildTimeline,
  currentPrize,
  currentScore,
  isFinal,
  isLive,
  type PrizePeriod,
  resizeSelection,
  squareAt,
  squareOwner,
} from "@/lib/squares-game";
import { claimErrorMessage } from "@/lib/wallet-batching";

export default function ContestPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const contestId = params.contestId as string;
  const account = useActiveAccount();

  // Use the new useContestData hook for data fetching and caching
  const {
    contest,
    gameScore,
    boxOwners,
    isLoading: loading,
  } = useContestData(contestId);

  // Fetch game details for additional game information
  const { data: gameDetails } = useGameDetails(contest?.gameId);

  // Fetch OpenSea listings for this contest
  const { listings } = useBoxListings(contestId);

  // Local UI state
  const [selectedBoxes, setSelectedBoxes] = useState<number[]>([]);
  const [selectedUserAddress, setSelectedUserAddress] = useState<string | null>(
    null,
  );
  const [selectedBoxTokenId, setSelectedBoxTokenId] = useState<number | null>(
    null,
  );
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isAddMiniAppDialogOpen, setIsAddMiniAppDialogOpen] = useState(false);
  const autoOpenKeyRef = useRef<string | null>(null);

  // Check if user is in mini app
  const { isInMiniApp } = useFarcasterContext();

  const formatPrize = usePrizeFormat(contest?.boxCost.currency ?? ZERO_ADDRESS);

  const handleBoxClick = (boxPosition: number) => {
    if (!contest?.boxesCanBeClaimed) return;

    // Calculate the actual NFT token ID from the box position
    const actualTokenId = contest.id * 100 + boxPosition;
    const box = boxOwners.find(b => b.tokenId === actualTokenId);

    // Allow clicking if box is unowned (zero address) OR owned by contest contract
    const isClaimable =
      !box ||
      box.owner === ZERO_ADDRESS ||
      box.owner.toLowerCase() === contests[chain.id].toLowerCase();

    if (!isClaimable) {
      return; // Already claimed by a real user
    }

    setSelectedBoxes(prev => {
      if (prev.includes(boxPosition)) {
        return prev.filter(id => id !== boxPosition);
      } else {
        return [...prev, boxPosition];
      }
    });
  };

  const handleClaimedBoxClick = (address: string, tokenId: number) => {
    setSelectedUserAddress(address);
    setSelectedBoxTokenId(tokenId);
    setIsProfileModalOpen(true);
  };

  useEffect(() => {
    if (!contest) return;

    const boxTokenIdParam = searchParams.get("boxTokenId");
    const ownerParam = searchParams.get("owner");

    if (!boxTokenIdParam || !ownerParam) return;

    const parsedTokenId = Number(boxTokenIdParam);
    if (!Number.isFinite(parsedTokenId)) return;

    const autoOpenKey = `${parsedTokenId}-${ownerParam}`;
    if (autoOpenKeyRef.current === autoOpenKey) return;

    if (
      selectedBoxTokenId === parsedTokenId &&
      selectedUserAddress === ownerParam &&
      isProfileModalOpen
    ) {
      return;
    }

    autoOpenKeyRef.current = autoOpenKey;
    setSelectedUserAddress(ownerParam);
    setSelectedBoxTokenId(parsedTokenId);
    setIsProfileModalOpen(true);
  }, [
    contest,
    isProfileModalOpen,
    searchParams,
    selectedBoxTokenId,
    selectedUserAddress,
  ]);

  const { handleClaimBoxes: claimBoxes, claimStep } = useClaimBoxes();

  const handleClaimBoxes = async () => {
    if (!selectedBoxes || selectedBoxes.length === 0) {
      console.warn("No boxes selected to claim");
      return;
    }

    if (!contest) {
      console.warn("No contest data available");
      return;
    }

    try {
      await claimBoxes(
        selectedBoxes,
        contest.id,
        undefined,
        {
          boxCost: {
            // Ensure amount is a string (not scientific notation)
            // If it's already a string, use it; if it's a number, convert safely
            amount:
              typeof contest.boxCost.amount === "string"
                ? contest.boxCost.amount
                : contest.boxCost.amount.toString(),
            currency: contest.boxCost.currency,
          },
        },
        // onSuccess callback
        async () => {
          // Clear selected boxes after successful claim
          setSelectedBoxes([]);
          toast.success("Boxes claimed successfully!");

          // Show mini app upsell dialog if user is in mini app and hasn't already added it
          if (isInMiniApp && !isMiniAppAdded()) {
            setIsAddMiniAppDialogOpen(true);
          }
        },
        // onError callback
        error => {
          console.error("Failed to claim boxes:", error);
          toast.error(claimErrorMessage(error));
        },
      );
    } catch (error) {
      console.error("Failed to claim boxes:", error);
      toast.error(claimErrorMessage(error));
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <main className="container mx-auto px-4 py-8">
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
        <main className="container mx-auto px-4 py-8">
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

  const unsoldOwners = [ZERO_ADDRESS, contests[chain.id]];
  const ownerAt = (position: number | null) =>
    squareOwner(contest.id, boxOwners, position, unsoldOwners);
  const openSquare = (position: number) => {
    const owner = ownerAt(position);
    if (owner) handleClaimedBoxClick(owner, contest.id * 100 + position);
  };
  const openBoxes = contest.boxesCanBeClaimed
    ? boxOwners
        .map(({ tokenId }) => tokenId % 100)
        .filter(position => ownerAt(position) === null)
    : [];

  const score = currentScore(gameScore);
  const live = isLive(gameScore);
  const final = isFinal(gameScore);
  const prizePeriod: PrizePeriod | null = final ? 4 : currentPrize(gameScore);
  const holding = score && squareAt(contest, score);
  const events = buildTimeline(
    contest.totalRewards,
    getPayoutStrategyType(contest.payoutStrategy),
    gameScore,
  );
  const holdingAmount = events.find(
    event => event.id === `prize-${prizePeriod}`,
  )?.amount;
  const viewer = account?.address.toLowerCase();
  const viewerWon = final
    ? events
        .filter(
          event =>
            event.score &&
            viewer &&
            ownerAt(squareAt(contest, event.score))?.toLowerCase() === viewer,
        )
        .reduce((sum, event) => sum + (event.amount ?? 0), 0)
    : 0;

  return (
    <div className="min-h-screen bg-background">
      <main className="container mx-auto px-4 pb-8 sm:pt-6">
        {gameScore && <Scoreboard details={gameDetails} game={gameScore} />}
        {gameScore && score && prizePeriod && holding !== null && (
          <WinningNow
            game={gameScore}
            owner={ownerAt(holding)}
            period={prizePeriod}
            prize={holdingAmount == null ? null : formatPrize(holdingAmount)}
            score={score}
            viewer={account?.address}
            viewerTotal={viewerWon > 0 ? formatPrize(viewerWon) : null}
            onOpen={() => openSquare(holding)}
          />
        )}

        <div className="pt-5">
          <ContestHeader contest={contest} gameStatus={gameScore?.gameStatus} />
        </div>
        {contest.boxesCanBeClaimed && <ContestStats contest={contest} />}

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {gameScore && score && live && contest.randomValuesSet && (
            <div className="min-w-0 self-start lg:col-start-3">
              <NextScore
                contest={contest}
                game={gameScore}
                ownerAt={ownerAt}
                score={score}
                viewer={account?.address}
                onOpenSquare={openSquare}
              />
            </div>
          )}

          {/* Football Grid */}
          <div className="min-w-0 lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-1">
            {openBoxes.length > 0 && (
              <QuickPick
                available={openBoxes.length}
                count={selectedBoxes.length}
                disabled={claimStep !== null}
                onChange={count =>
                  setSelectedBoxes(prev =>
                    resizeSelection(prev, openBoxes, count),
                  )
                }
                onShuffle={() =>
                  setSelectedBoxes(prev =>
                    resizeSelection([], openBoxes, prev.length),
                  )
                }
              />
            )}
            <FootballGrid
              key={contest.id}
              boxOwners={boxOwners}
              claimStep={claimStep}
              contest={contest}
              gameScore={gameScore}
              holding={live ? holding : null}
              listings={listings}
              selectedBoxes={selectedBoxes}
              onBoxClick={handleBoxClick}
              onClaimBoxes={handleClaimBoxes}
              onClaimedBoxClick={handleClaimedBoxClick}
              onClear={() => setSelectedBoxes([])}
              onUndo={() => setSelectedBoxes(prev => prev.slice(0, -1))}
            />
          </div>

          <div className="min-w-0 self-start lg:col-start-3">
            <PrizeTimeline
              contest={contest}
              game={gameScore}
              ownerAt={ownerAt}
              viewer={account?.address}
              onOpenSquare={openSquare}
            />
          </div>
        </div>

        {!contest.boxesCanBeClaimed && (
          <div className="mt-8">
            <ContestStats contest={contest} />
          </div>
        )}

        <div className="mt-8">
          <BoxOwnersSection boxOwners={boxOwners} contest={contest} />
        </div>

        {/* Comments Section */}
        <div className="mt-8">
          <CommentSection contestId={contestId} />
        </div>
      </main>

      {/* User Profile Modal */}
      <UserProfileModal
        address={selectedUserAddress}
        boxTokenId={selectedBoxTokenId}
        contest={contest}
        currentUserAddress={account?.address ?? null}
        gameScore={gameScore}
        listing={selectedBoxTokenId ? listings.get(selectedBoxTokenId) : null}
        open={isProfileModalOpen}
        onOpenChange={open => {
          setIsProfileModalOpen(open);
          if (!open) {
            setSelectedUserAddress(null);
            setSelectedBoxTokenId(null);
            if (searchParams.get("boxTokenId") || searchParams.get("owner")) {
              router.replace(`/contest/${contestId}`, { scroll: false });
            }
          }
        }}
      />

      {/* Add Mini App Dialog - shown after successful box purchase */}
      <AddMiniAppDialog
        open={isAddMiniAppDialogOpen}
        onOpenChange={setIsAddMiniAppDialogOpen}
      />
    </div>
  );
}
