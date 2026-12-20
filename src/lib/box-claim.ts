import { getContract, getGasPrice, readContract } from "thirdweb";

import { chain, randomNumbers } from "@/constants";

export async function quoteRandomness() {
  const { client } = await import("@/providers/Thirdweb");
  const gasPrice = await getGasPrice({ client, chain });
  // The wrapper charges at execution gas price, including the wallet tip.
  // Reserve headroom for price changes. Contests returns unused ETH.
  return readContract({
    contract: getContract({ client, chain, address: randomNumbers[chain.id] }),
    method:
      "function estimateRequestPrice(uint256 gasPriceWei) view returns (uint256)",
    params: [gasPrice * 2n],
  });
}

export async function claimValue(
  claimed: number,
  selected: number,
  nativeCost: bigint,
  quote = quoteRandomness,
) {
  if (claimed + selected < 100) return nativeCost;
  return nativeCost + (await quote());
}
