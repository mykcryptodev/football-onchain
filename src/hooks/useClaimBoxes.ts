import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  encode,
  getContract,
  prepareContractCall,
  readContract,
  ZERO_ADDRESS,
} from "thirdweb";
import { allowance as allowanceOf, approve } from "thirdweb/extensions/erc20";
import {
  useActiveAccount,
  useCapabilities,
  useSendAndConfirmCalls,
  useSendAndConfirmTransaction,
} from "thirdweb/react";

import { chain, contests } from "@/constants";
import { typedContestsAbi as contestsAbi } from "@/constants/abis/contests";
import { claimValue } from "@/lib/box-claim";
import { invalidateContestCaches } from "@/lib/cache-utils";
import { isUserRejection, supportsAtomicBatch } from "@/lib/wallet-batching";
import { client } from "@/providers/Thirdweb";

interface ContestData {
  boxCost?: {
    amount: string;
    currency: string;
  };
}

/**
 * Hook for claiming boxes in contests.
 *
 * ERC-20 contests:
 * - allowance already covers the cost: one claim transaction
 * - wallet supports atomic EIP-5792 batching on Base: approve + claim in one call
 * - otherwise (or if the batch fails for a reason other than the user declining):
 *   approve, wait for confirmation, then claim
 *
 * For ETH payments, always uses single transaction regardless of wallet capabilities.
 */
export function useClaimBoxes() {
  const [claimStep, setClaimStep] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const account = useActiveAccount();
  const queryClient = useQueryClient();
  const { mutateAsync: sendTransactionAsync } = useSendAndConfirmTransaction();
  const { mutateAsync: sendCallsAsync } = useSendAndConfirmCalls();
  // Capabilities for Base only; a multi-chain map would always look truthy.
  const { data: capabilities, isLoading: capabilitiesLoading } =
    useCapabilities({ chainId: chain.id });

  const contestsContract = getContract({
    client,
    address: contests[chain.id],
    abi: contestsAbi,
    chain,
  });

  const handleClaimBoxes = async (
    boxNumbers: number[],
    contestId: number,
    playerAddress?: string,
    contestData?: ContestData,
    onSuccess?: () => void,
    onError?: (error: Error) => void,
  ) => {
    if (!account) {
      throw new Error("No wallet connected");
    }

    if (!boxNumbers || boxNumbers.length === 0) {
      throw new Error("No boxes selected to claim");
    }

    // Convert box numbers to actual token IDs
    // Formula: tokenId = boxNumber + (contestId * 100)
    // Each contest has 100 boxes (0-99), so contest 0: boxes 0-99, contest 1: boxes 100-199, etc.
    const tokenIds = boxNumbers.map(boxNumber => boxNumber + contestId * 100);

    try {
      setClaimStep("Checking…");
      setError(null);

      // Use the connected account address if no player address is provided
      const player = playerAddress || account.address;

      // Calculate the total cost for the boxes
      if (contestData?.boxCost) {
        const numBoxes = tokenIds.length;
        const boxCostWei = BigInt(contestData.boxCost.amount);
        const totalCost = boxCostWei * BigInt(numBoxes);

        const isNative = contestData.boxCost.currency === ZERO_ADDRESS;
        const prepareClaim = async () => {
          const latest = await readContract({
            contract: contestsContract,
            method: "getContestData",
            params: [BigInt(contestId)],
          });
          const value = await claimValue(
            Number(latest.boxesClaimed),
            numBoxes,
            isNative ? totalCost : 0n,
          );
          const claimTx = prepareContractCall({
            contract: contestsContract,
            method: "claimBoxes",
            params: [tokenIds.map(id => BigInt(id)), player],
            value,
          });

          return { claimTx, value };
        };

        if (isNative) {
          const { claimTx } = await prepareClaim();
          setClaimStep("Claiming…");
          await sendTransactionAsync(claimTx);
          await invalidateContestCaches(contestId.toString(), queryClient);
          onSuccess?.();
          return;
        }

        // ERC-20: approve + claim. Skip the approval when the allowance already
        // covers the cost; batch both in one EIP-5792 call when the wallet can
        // do it atomically on Base; otherwise approve, wait, then claim.
        const tokenContract = getContract({
          client,
          address: contestData.boxCost.currency,
          chain,
        });

        const done = async () => {
          await invalidateContestCaches(contestId.toString(), queryClient);
          onSuccess?.();
        };

        const allowance = await allowanceOf({
          contract: tokenContract,
          owner: account.address,
          spender: contestsContract.address,
        });

        try {
          if (allowance >= totalCost) {
            const { claimTx } = await prepareClaim();
            setClaimStep("Claiming…");
            await sendTransactionAsync(claimTx);
            await done();
            return;
          }

          const approvalTx = approve({
            contract: tokenContract,
            spender: contestsContract.address,
            amountWei: totalCost,
          });

          if (supportsAtomicBatch(capabilities)) {
            const { claimTx, value } = await prepareClaim();
            try {
              const claimCall = {
                to: contestsContract.address,
                data: await encode(claimTx),
                value,
                chain,
                client,
              };
              setClaimStep("Claiming…");
              await sendCallsAsync({
                calls: [approvalTx, claimCall],
                atomicRequired: true,
              });
              await done();
              return;
            } catch (batchError) {
              // Never ask again after the user said no.
              if (isUserRejection(batchError)) throw batchError;
              console.warn(
                "Batched approve + claim failed, using separate transactions:",
                batchError,
              );
            }
          }

          setClaimStep("1/2 · Approve");
          await sendTransactionAsync(approvalTx);
          setClaimStep("2/2 · Claim");
          const { claimTx } = await prepareClaim();
          await sendTransactionAsync(claimTx);
          await done();
          return;
        } catch (txError) {
          console.error("Error claiming boxes with ERC-20:", txError);
          setError(txError as Error);
          onError?.(txError as Error);
          return;
        }
      }
    } catch (err) {
      console.error("Error claiming boxes:", err);
      setError(err as Error);
      throw err;
    } finally {
      setClaimStep(null);
    }
  };

  return {
    handleClaimBoxes,
    claimStep,
    isLoading: claimStep !== null,
    error,
    walletCapabilities: capabilities,
    capabilitiesLoading,
    supportsBatching: !capabilitiesLoading && supportsAtomicBatch(capabilities),
  };
}
