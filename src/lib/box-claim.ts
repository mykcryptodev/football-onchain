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

/**
 * Short label for the randomness reserve: two significant digits of ETH,
 * plus a rough dollar amount when the ETH price is known.
 */
export function formatReserve(wei: bigint, ethPriceUsd?: number) {
  const eth = Number(wei) / 1e18;
  const ethLabel = `${Number(eth.toPrecision(2)).toLocaleString("en-US", {
    maximumSignificantDigits: 2,
    maximumFractionDigits: 18,
  })} ETH`;
  if (!ethPriceUsd) return ethLabel;
  const usd = eth * ethPriceUsd;
  const usdLabel = usd < 0.01 ? "< $0.01" : `~$${usd.toFixed(2)}`;
  return `${ethLabel} (${usdLabel})`;
}
