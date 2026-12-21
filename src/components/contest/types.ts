// Shared types for contest components
export interface Contest {
  id: number;
  gameId: number;
  creator: string;
  rows: number[];
  cols: number[];
  boxCost: {
    currency: string;
    amount: string | number; // Keep as string to avoid scientific notation for large wei amounts
  };
  boxesCanBeClaimed: boolean;
  payoutsPaid: {
    totalPayoutsMade: number;
    totalAmountPaid: number;
  };
  totalRewards: number;
  boxesClaimed: number;
  randomValuesSet: boolean;
  title: string;
  description: string;
  payoutStrategy: string; // Address of the payout strategy contract
  payoutTransactionHash?: string | null; // Transaction hash of the payout transaction
}

export interface PayoutInfo {
  winner: string;
  amount: number;
  reason: string;
  quarter: number;
  eventIndex: number;
}

export enum PayoutStrategyType {
  QUARTERS_ONLY = "quarters-only",
  SCORE_CHANGES = "score-changes",
  UNKNOWN = "unknown", // For legacy or unrecognized payout strategies
}

export interface ScoringPlay {
  id: string;
  type: {
    id: string;
    text: string;
    abbreviation: string;
  };
  text: string;
  awayScore: number;
  homeScore: number;
  period: {
    number: number;
  };
  clock: {
    value: number;
    displayValue: string;
  };
  team: {
    id: string;
    displayName: string;
    abbreviation: string;
    logo: string;
  };
  scoringType: {
    name: string;
    displayName: string;
    abbreviation: string;
  };
}

export interface GameScore {
  gameStatus?: string;
  /** Live score; absent before kickoff. */
  awayScore?: number | null;
  homeScore?: number | null;
  /** Period being played (5+ is overtime). Only set while the game is live. */
  period?: number | null;
  clock?: string | null;
  /** Running score at the end of each finished quarter. */
  periodScores?: { away: number; home: number }[];
  awayTeamLogo?: { light?: string; dark?: string };
  homeTeamLogo?: { light?: string; dark?: string };
  id: number;
  homeQ1LastDigit: number;
  homeQ2LastDigit: number;
  homeQ3LastDigit: number;
  homeFLastDigit: number;
  awayQ1LastDigit: number;
  awayQ2LastDigit: number;
  awayQ3LastDigit: number;
  awayFLastDigit: number;
  qComplete: number;
  requestInProgress: boolean;
  homeTeamName?: string;
  awayTeamName?: string;
  homeTeamAbbreviation?: string;
  awayTeamAbbreviation?: string;
  homeTeamColor?: string;
  awayTeamColor?: string;
  scoringPlays?: ScoringPlay[];
}

export interface BoxOwner {
  tokenId: number;
  owner: string;
  row: number;
  col: number;
}

// OpenSea Listing Types
// For Sale styling: ring-amber-400/80 (ring), bg-amber-500 (badge)

export interface OpenSeaListingPrice {
  current: {
    currency: string;
    decimals: number;
    value: string; // Price in wei
  };
}

export interface OpenSeaListingMaker {
  address: string;
}

export interface OpenSeaListing {
  order_hash: string;
  chain: string;
  type: string;
  price: OpenSeaListingPrice;
  protocol_address: string;
  protocol_data: {
    parameters: {
      offerer: string;
      zone: string;
      offer: Array<{
        itemType: number;
        token: string;
        identifierOrCriteria: string;
        startAmount: string;
        endAmount: string;
      }>;
      consideration: Array<{
        itemType: number;
        token: string;
        identifierOrCriteria: string;
        startAmount: string;
        endAmount: string;
        recipient: string;
      }>;
      orderType: number;
      startTime: string;
      endTime: string;
      zoneHash: string;
      salt: string;
      conduitKey: string;
      counter: string;
      totalOriginalConsiderationItems: number;
    };
    signature: string;
  };
  maker: OpenSeaListingMaker;
  taker: OpenSeaListingMaker | null;
  expiration_time: number;
  remaining_quantity: number;
  status: string;
}
