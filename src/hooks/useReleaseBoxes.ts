import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { getContract, prepareContractCall } from "thirdweb";
import { useActiveAccount, useSendAndConfirmTransaction } from "thirdweb/react";

import { chain, contests } from "@/constants";
import { abi as contestsAbi } from "@/constants/abis/contests";
import { invalidateContestCaches } from "@/lib/cache-utils";
import { client } from "@/providers/Thirdweb";

/**
 * Give up boxes before numbers are assigned and get their price back.
 * The contract checks that the caller owns every box and that the contest is
 * still open; all boxes must belong to the same contest.
 */
export function useReleaseBoxes() {
  const [isLoading, setIsLoading] = useState(false);
  const account = useActiveAccount();
  const queryClient = useQueryClient();
  const { mutateAsync: sendTransaction } = useSendAndConfirmTransaction();

  const releaseBoxes = async (contestId: number, tokenIds: number[]) => {
    if (!account) throw new Error("No wallet connected");
    if (tokenIds.length === 0) throw new Error("No boxes selected");

    const contract = getContract({
      client,
      address: contests[chain.id],
      abi: contestsAbi,
      chain,
    });

    setIsLoading(true);
    try {
      const transaction = prepareContractCall({
        contract,
        method: "function releaseBoxes(uint256[] tokenIds) external",
        params: [tokenIds.map(id => BigInt(id))],
      });
      const receipt = await sendTransaction(transaction);
      await invalidateContestCaches(contestId.toString(), queryClient);
      return receipt;
    } finally {
      setIsLoading(false);
    }
  };

  return { releaseBoxes, isLoading };
}
