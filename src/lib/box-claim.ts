import { getContract, getGasPrice, readContract } from "thirdweb";

import { chain, randomNumbers } from "@/constants";

// Wallet batches set their own gas fees after we encode the calls. Contest
// 88 used 0.028675 gwei with a 0.046743 gwei cap. Floor the VRF quote,
// not the transaction gas price. Contests returns unused ETH to the caller.
export function randomnessQuoteGasPrice(networkPrice: bigint) {
  const floor = 50_000_000n; // 0.05 gwei on Base
  const buffered = networkPrice * 2n;
  return buffered > floor ? buffered : floor;
}

export async function quoteRandomness() {
  const { client } = await import("@/providers/Thirdweb");
  const gasPrice = await getGasPrice({ client, chain });
  // The wrapper charges at execution gas price, including the wallet tip.
  // Reserve headroom for price changes. Contests returns unused ETH.
  return readContract({
    contract: getContract({ client, chain, address: randomNumbers[chain.id] }),
    method:
      "function estimateRequestPrice(uint256 gasPriceWei) view returns (uint256)",
    params: [randomnessQuoteGasPrice(gasPrice)],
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
