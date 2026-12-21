import { useQuery } from "@tanstack/react-query";
import { Maximize2, Minimize2, Undo2, X } from "lucide-react";
import { useState } from "react";
import { ZERO_ADDRESS } from "thirdweb";
import {
  AccountAvatar,
  AccountProvider,
  Blobbie,
  useActiveAccount,
  useWalletBalance,
} from "thirdweb/react";
import { formatUnits } from "viem";

import { WalletButton } from "@/components/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { chain, contests } from "@/constants";
import { useBalanceRefresh } from "@/hooks/useBalanceRefresh";
import { useSwapToken } from "@/hooks/useSwapToken";
import { useTeamColors } from "@/hooks/useTeamColors";
import { useTokenInfo } from "@/hooks/useTokenInfo";
import { useTokenPricing } from "@/hooks/useTokenPricing";
import { useUserProfile } from "@/hooks/useUserProfile";
import { formatReserve, quoteRandomness } from "@/lib/box-claim";
import { getPayoutStrategyType } from "@/lib/payout-utils";
import { resolveAvatarUrl } from "@/lib/utils";
import { client } from "@/providers/Thirdweb";

import { SwapModal } from "./SwapModal";
import {
  BoxOwner,
  Contest,
  GameScore,
  OpenSeaListing,
  PayoutStrategyType,
} from "./types";

interface FootballGridProps {
  contest: Contest;
  boxOwners: BoxOwner[];
  gameScore: GameScore | null;
  selectedBoxes: number[];
  onClear: () => void;
  onUndo: () => void;
  onBoxClick: (tokenId: number) => void;
  onClaimedBoxClick?: (address: string, tokenId: number) => void;
  onClaimBoxes?: () => void;
  claimStep: string | null;
  listings?: Map<number, OpenSeaListing>;
  /** Square holding the prize in play, marked on the board. */
  holding?: number | null;
}

function ClaimedBoxAvatar({ owner }: { owner: string }) {
  const { profile } = useUserProfile(owner);
  const avatarUrl = resolveAvatarUrl(profile?.avatar);

  if (!avatarUrl) {
    return (
      <AccountProvider address={owner} client={client}>
        <AccountAvatar
          fallbackComponent={
            <Blobbie
              address={owner}
              className="size-6 sm:size-8 rounded-full"
            />
          }
          style={{
            width: "clamp(24px, 5vw, 32px)",
            height: "clamp(24px, 5vw, 32px)",
            borderRadius: "100%",
          }}
        />
      </AccountProvider>
    );
  }

  return (
    <Avatar className="size-6 sm:size-8">
      {avatarUrl ? (
        <AvatarImage alt={profile?.name || "User avatar"} src={avatarUrl} />
      ) : null}
      <AvatarFallback className="bg-transparent p-0">
        <Blobbie address={owner} className="size-6 sm:size-8 rounded-full" />
      </AvatarFallback>
    </Avatar>
  );
}

export function FootballGrid({
  contest,
  boxOwners,
  gameScore,
  selectedBoxes,
  onClear,
  onUndo,
  onBoxClick,
  onClaimedBoxClick,
  onClaimBoxes,
  claimStep,
  listings,
  holding = null,
}: FootballGridProps) {
  const isClaimingBoxes = claimStep !== null;
  const [fitBoard, setFitBoard] = useState(true);
  const fillsGrid =
    selectedBoxes.length > 0 &&
    Number(contest.boxesClaimed) + selectedBoxes.length >= 100;
  const { pricing: ethPrice } = useTokenPricing(ZERO_ADDRESS);
  const { data: reserve } = useQuery({
    queryKey: ["squares-randomness-quote", chain.id],
    queryFn: quoteRandomness,
    enabled: fillsGrid,
    refetchInterval: 15000,
  });
  const account = useActiveAccount();
  const currentUserAddress = account?.address?.toLowerCase();

  // Fetch token metadata using hook
  const { tokenInfo } = useTokenInfo(contest.boxCost.currency);

  // Swap token hook for both mini app and non-mini app users
  const { swap, isSwapping, swapError, isModalOpen, closeModal, isInMiniApp } =
    useSwapToken(tokenInfo);

  const isRealUser = (address: string) => {
    if (address === ZERO_ADDRESS) return false;
    // Check if it's the contest contract address (not a real user)
    const contestAddress = contests[chain.id];
    return address.toLowerCase() !== contestAddress.toLowerCase();
  };

  const totalCost =
    BigInt(contest.boxCost.amount) * BigInt(selectedBoxes.length);
  // Box selection is synchronous. Only the token metadata needs a network read.
  const formatCost = (amount: bigint) =>
    tokenInfo?.decimals == null ? "—" : formatUnits(amount, tokenInfo.decimals);

  const { data: walletBalance, refetch: refetchWalletBalance } =
    useWalletBalance(
      {
        address: account?.address,
        chain,
        client,
        tokenAddress:
          contest.boxCost.currency.toLowerCase() === ZERO_ADDRESS.toLowerCase()
            ? undefined
            : contest.boxCost.currency,
      },
      {
        enabled: Boolean(account?.address),
      },
    );
  const { start: startBalanceRefresh } = useBalanceRefresh({
    refetch: refetchWalletBalance,
  });
  const balanceValue = walletBalance?.value ?? null;
  const hasInsufficientFunds =
    balanceValue !== null && balanceValue < totalCost;
  const missingAmount = hasInsufficientFunds
    ? totalCost - balanceValue
    : BigInt(0);
  const getBoxColor = (
    boxPosition: number,
    actualTokenId: number,
    boxOwner?: string,
  ) => {
    if (selectedBoxes.includes(boxPosition)) {
      return "bg-primary text-primary-foreground font-bold";
    }
    const box = boxOwners.find(b => b.tokenId === actualTokenId);
    if (!box) {
      // Default neutral styling for unclaimed boxes
      return contest?.boxesCanBeClaimed
        ? "bg-background hover:bg-muted/50 cursor-pointer"
        : "bg-background";
    }

    // Check if this box belongs to the current user
    const isMyBox =
      currentUserAddress &&
      boxOwner &&
      boxOwner.toLowerCase() === currentUserAddress;

    // If owned by a real user, use neutral colors unless it's the current user's box
    if (box.owner !== ZERO_ADDRESS && isRealUser(box.owner)) {
      if (isMyBox) {
        // Highlight current user's boxes with a subtle accent
        return "bg-muted/30";
      }
      // Neutral for other users' boxes
      return "bg-background";
    }

    // If owned by contest contract or zero address, it's claimable
    if (contest?.boxesCanBeClaimed) {
      return "bg-background hover:bg-muted/50 cursor-pointer";
    }

    return "bg-background";
  };

  const isWinningBox = (row: number, col: number, quarter: number) => {
    if (!gameScore || !contest?.randomValuesSet) return false;

    const homeScore =
      quarter === 1
        ? gameScore.homeQ1LastDigit
        : quarter === 2
          ? gameScore.homeQ2LastDigit
          : quarter === 3
            ? gameScore.homeQ3LastDigit
            : gameScore.homeFLastDigit;

    const awayScore =
      quarter === 1
        ? gameScore.awayQ1LastDigit
        : quarter === 2
          ? gameScore.awayQ2LastDigit
          : quarter === 3
            ? gameScore.awayQ3LastDigit
            : gameScore.awayFLastDigit;

    return contest.rows[row] === homeScore && contest.cols[col] === awayScore;
  };

  const isScoreChangeWinner = (row: number, col: number) => {
    if (!gameScore?.scoringPlays || !contest?.randomValuesSet) return false;

    // Check if this box won any score changes
    return gameScore.scoringPlays.some(play => {
      const homeLastDigit = play.homeScore % 10;
      const awayLastDigit = play.awayScore % 10;
      return (
        contest.rows[row] === homeLastDigit &&
        contest.cols[col] === awayLastDigit
      );
    });
  };

  // Get team colors with dark mode support
  const formatTeamColor = useTeamColors();
  const awayTeamColor = formatTeamColor(gameScore?.awayTeamColor);
  const homeTeamColor = formatTeamColor(gameScore?.homeTeamColor);
  const awayTeamName = gameScore?.awayTeamName || "Away";
  const homeTeamName = gameScore?.homeTeamName || "Home";

  // Helper function to get text color class based on background color (for contrast)
  const getTextColorClass = (bgColor: string | undefined) => {
    if (!bgColor) return "text-foreground";
    try {
      // Convert hex to RGB
      const hex = bgColor.replace("#", "");
      if (hex.length !== 6) return "text-foreground";
      const r = parseInt(hex.substring(0, 2), 16);
      const g = parseInt(hex.substring(2, 4), 16);
      const b = parseInt(hex.substring(4, 6), 16);
      // Calculate luminance
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return luminance > 0.5 ? "text-black" : "text-white";
    } catch {
      return "text-foreground";
    }
  };

  const handleSwap = async () => {
    startBalanceRefresh();
    await swap();
  };

  return (
    <>
      {/* Only render SwapModal for non-mini-app users to avoid conflicts */}
      {!isInMiniApp && (
        <SwapModal
          isOpen={isModalOpen}
          tokenInfo={tokenInfo}
          onClose={closeModal}
        />
      )}
      <div className="w-full">
        {/* Team names header */}
        {(awayTeamName || homeTeamName) && (
          <div className="mb-4 text-center text-lg sm:text-xl font-semibold">
            <span
              className={awayTeamColor ? undefined : "text-foreground"}
              style={
                awayTeamColor
                  ? { color: awayTeamColor, display: "inline-block" }
                  : undefined
              }
            >
              {awayTeamName}
            </span>
            <span className="text-muted-foreground mx-2">@</span>
            <span
              className={homeTeamColor ? undefined : "text-foreground"}
              style={
                homeTeamColor
                  ? { color: homeTeamColor, display: "inline-block" }
                  : undefined
              }
            >
              {homeTeamName}
            </span>
          </div>
        )}
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {contest.boxesCanBeClaimed
              ? "Tap an empty square to select or deselect it."
              : "Tap a claimed square to see its owner."}
            {!fitBoard && (
              <span className="block font-medium text-foreground min-[542px]:hidden">
                Swipe to see more columns.
              </span>
            )}
          </p>
          <Button
            className="h-[44px] min-[542px]:hidden"
            type="button"
            variant="outline"
            onClick={() => setFitBoard(value => !value)}
          >
            {fitBoard ? <Maximize2 aria-hidden /> : <Minimize2 aria-hidden />}
            {fitBoard ? "Enlarge" : "Fit board"}
          </Button>
        </div>
        <div className="overflow-x-auto overscroll-x-contain scroll-pl-12 rounded-xl border bg-muted/40">
          <div
            className={`grid grid-cols-11 gap-0.5 sm:gap-1 w-full p-0.5 sm:p-1 ${fitBoard ? "" : "min-w-[508px] sm:min-w-0"}`}
          >
            {/* Header row with away team scores */}
            <div className="aspect-square bg-muted p-1 sm:p-2 text-center font-semibold text-xs sm:text-sm border border-border rounded flex items-center justify-center min-w-0" />
            {contest.cols.map((col, i) => (
              <div
                key={i}
                className={`aspect-square p-1 sm:p-2 text-center font-semibold text-xs sm:text-sm border border-border rounded flex items-center justify-center min-w-0 ${
                  awayTeamColor
                    ? getTextColorClass(awayTeamColor)
                    : "bg-muted text-foreground"
                }`}
                style={
                  awayTeamColor
                    ? {
                        backgroundColor: awayTeamColor,
                      }
                    : {}
                }
              >
                {contest.randomValuesSet ? col : ""}
              </div>
            ))}

            {/* Grid rows */}
            {Array.from({ length: 10 }, (_, row) => (
              <div key={row} className="contents">
                {/* Home team score header */}
                <div
                  className={`sticky left-0 z-10 aspect-square p-1 sm:p-2 text-center font-semibold text-xs sm:text-sm border border-border rounded flex items-center justify-center min-w-0 ${
                    homeTeamColor
                      ? getTextColorClass(homeTeamColor)
                      : "bg-muted text-foreground"
                  }`}
                  style={
                    homeTeamColor
                      ? {
                          backgroundColor: homeTeamColor,
                        }
                      : {}
                  }
                >
                  {contest.randomValuesSet ? contest.rows[row] : ""}
                </div>

                {/* Box cells */}
                {Array.from({ length: 10 }, (_, col) => {
                  const boxPosition = row * 10 + col; // Grid position (0-99)
                  const expectedTokenId = contest.id * 100 + boxPosition; // Actual NFT token ID
                  const box = boxOwners.find(
                    b => b.tokenId === expectedTokenId,
                  );

                  // Check for quarter winners
                  const isQuarterWinner =
                    gameScore &&
                    ((gameScore.qComplete >= 1 && isWinningBox(row, col, 1)) ||
                      (gameScore.qComplete >= 2 && isWinningBox(row, col, 2)) ||
                      (gameScore.qComplete >= 3 && isWinningBox(row, col, 3)) ||
                      (gameScore.qComplete >= 4 && isWinningBox(row, col, 4)));

                  // Check for score change winners (only for score-changes strategy)
                  const isScoreChangeWinnerBox =
                    contest &&
                    getPayoutStrategyType(contest.payoutStrategy) ===
                      PayoutStrategyType.SCORE_CHANGES &&
                    isScoreChangeWinner(row, col);

                  const isWinner = isQuarterWinner || isScoreChangeWinnerBox;

                  // Check if box is claimed by a real user
                  const isClaimedByUser =
                    box?.owner &&
                    box.owner !== ZERO_ADDRESS &&
                    isRealUser(box.owner);

                  const isMyBox =
                    currentUserAddress &&
                    box?.owner &&
                    box.owner.toLowerCase() === currentUserAddress;

                  const isForSale = listings?.has(expectedTokenId) ?? false;

                  const borderColor = isWinner
                    ? "border-emerald-400 dark:border-emerald-500"
                    : "border-border";

                  const isHolding = holding === boxPosition;
                  const ringStyle = isHolding
                    ? "z-[2] ring-4 ring-primary"
                    : isForSale
                      ? "ring-2 ring-amber-400/80"
                      : isMyBox
                        ? "ring-2 ring-sky-400/80"
                        : "";

                  return (
                    <button
                      key={col}
                      aria-label={`Square ${boxPosition}${isMyBox ? ", yours" : isClaimedByUser ? ", claimed" : ""}${isForSale ? ", for sale" : ""}${isWinner ? ", winner" : ""}${isHolding ? ", winning now" : ""}`}
                      type="button"
                      aria-pressed={
                        !isClaimedByUser && contest.boxesCanBeClaimed
                          ? selectedBoxes.includes(boxPosition)
                          : undefined
                      }
                      className={`
                       square-tile touch-manipulation relative focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary aspect-square p-0 sm:p-1 text-[10px] sm:text-xs text-center flex flex-col justify-center items-center transition-colors rounded border ${borderColor} min-w-0
                       ${
                         isWinner
                           ? "bg-emerald-100 dark:bg-emerald-900/30"
                           : getBoxColor(
                               boxPosition,
                               expectedTokenId,
                               box?.owner,
                             )
                       }
                       ${isClaimedByUser && !isWinner && !isMyBox && !isForSale ? "cursor-pointer hover:bg-muted/70" : ""}
                       ${ringStyle}
                     `}
                      disabled={
                        isClaimingBoxes ||
                        (!isClaimedByUser && !contest.boxesCanBeClaimed)
                      }
                      onClick={() => {
                        if (isClaimedByUser && onClaimedBoxClick && box) {
                          onClaimedBoxClick(box.owner, expectedTokenId);
                        } else {
                          onBoxClick(boxPosition);
                        }
                      }}
                    >
                      {isForSale ? (
                        <span className="absolute z-[1] right-0.5 top-0.5 rounded-full bg-amber-500 px-1 text-[7px] font-semibold uppercase tracking-wide text-white shadow-sm sm:text-[8px]">
                          Sale
                        </span>
                      ) : isMyBox ? (
                        <span className="absolute z-[1] right-0.5 top-0.5 rounded-full bg-sky-500 px-1 text-[7px] font-semibold uppercase tracking-wide text-white shadow-sm sm:text-[8px]">
                          You
                        </span>
                      ) : null}
                      {!isClaimedByUser && (
                        <span className="font-mono text-xs sm:text-sm">
                          {boxPosition}
                        </span>
                      )}
                      {isClaimedByUser && (
                        <ClaimedBoxAvatar owner={box.owner} />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {selectedBoxes.length > 0 && contest.boxesCanBeClaimed && (
          <div className="selection-tray fixed bottom-0 left-0 right-0 z-50 max-h-[50dvh] overflow-y-auto rounded-t-2xl border-t bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(0,0,0,.15)]">
            <div className="container mx-auto px-4 py-3 [overflow-wrap:anywhere]">
              <div className="flex items-center justify-between gap-3">
                <div aria-atomic="true" aria-live="polite" className="min-w-0">
                  <p className="text-sm font-medium text-muted-foreground">
                    {selectedBoxes.length}{" "}
                    {selectedBoxes.length === 1 ? "box" : "boxes"} · Subtotal
                  </p>
                  <p className="text-lg font-bold tabular-nums">
                    <span
                      key={totalCost.toString()}
                      className="selection-total inline-block"
                    >
                      {formatCost(totalCost)}
                    </span>{" "}
                    {tokenInfo?.symbol}
                  </p>
                </div>
                {!account ? (
                  <WalletButton checkout />
                ) : hasInsufficientFunds ? (
                  <p className="text-sm text-destructive text-right">
                    You need {formatCost(missingAmount)} {tokenInfo?.symbol}{" "}
                    more
                  </p>
                ) : (
                  <Button
                    className="h-11"
                    disabled={isClaimingBoxes}
                    onClick={onClaimBoxes}
                  >
                    {claimStep ?? "Claim boxes"}
                  </Button>
                )}
              </div>

              {fillsGrid && (
                <p className="mt-2 text-sm">
                  Filling the grid requests random numbers and locks the boxes.{" "}
                  Includes a small ETH fee for the draw:{" "}
                  {reserve
                    ? formatReserve(reserve, ethPrice?.priceUsd)
                    : "checking…"}
                  . Unused ETH is returned.
                </p>
              )}

              <div className="mt-2 flex items-center gap-1 border-t pt-1">
                <Button
                  className="h-[44px] px-2"
                  disabled={isClaimingBoxes}
                  type="button"
                  variant="ghost"
                  onClick={onUndo}
                >
                  <Undo2 aria-hidden /> Undo
                </Button>
                <Button
                  className="h-[44px] px-2"
                  disabled={isClaimingBoxes}
                  type="button"
                  variant="ghost"
                  onClick={onClear}
                >
                  <X aria-hidden /> Clear
                </Button>
                {tokenInfo && (
                  <Button
                    className="ml-auto h-[44px] min-w-0 px-2 text-primary"
                    disabled={isSwapping}
                    type="button"
                    variant="ghost"
                    onClick={handleSwap}
                  >
                    <span className="truncate">
                      {isSwapping ? "Opening…" : `Get ${tokenInfo.symbol}`}
                    </span>
                  </Button>
                )}
              </div>
              {swapError && (
                <p className="text-xs text-destructive" role="alert">
                  {swapError}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
