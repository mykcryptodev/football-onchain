import { Abi } from "thirdweb/utils";

export const typedContestsAbi = [
  {
    type: "constructor",
    inputs: [
      {
        name: "treasury_",
        type: "address",
        internalType: "address",
      },
      {
        name: "boxes_",
        type: "address",
        internalType: "contract Boxes",
      },
      {
        name: "gameScoreOracle_",
        type: "address",
        internalType: "contract GameScoreOracle",
      },
      {
        name: "contestsManager_",
        type: "address",
        internalType: "contract ContestsManager",
      },
      {
        name: "randomNumbers_",
        type: "address",
        internalType: "contract RandomNumbers",
      },
      {
        name: "firstContestId_",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "MAX_BOX_COST",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "MAX_DESCRIPTION_LENGTH",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "MAX_TITLE_LENGTH",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "PERCENT_DENOMINATOR",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "RANDOMNESS_TIMEOUT",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "REOPEN_GRACE",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "RESULT_TIMEOUT",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "TREASURY_FEE",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "acceptOwnership",
    inputs: [],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "approvedStrategies",
    inputs: [
      {
        name: "strategy",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [
      {
        name: "approved",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "autoRequestNumbers",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "spare",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "spent",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "boxes",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "address",
        internalType: "contract Boxes",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "cancelContest",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "cancelled",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "claimBoxes",
    inputs: [
      {
        name: "tokenIds",
        type: "uint256[]",
        internalType: "uint256[]",
      },
      {
        name: "player",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "payable",
  },
  {
    type: "function",
    name: "contestIdCounter",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "contestsByUser",
    inputs: [
      {
        name: "creator",
        type: "address",
        internalType: "address",
      },
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "contestsManager",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "address",
        internalType: "contract ContestsManager",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "createContest",
    inputs: [
      {
        name: "gameId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "boxCost",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "boxCurrency",
        type: "address",
        internalType: "address",
      },
      {
        name: "title",
        type: "string",
        internalType: "string",
      },
      {
        name: "description",
        type: "string",
        internalType: "string",
      },
      {
        name: "payoutStrategy",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "distributeUnsoldShare",
    inputs: [
      {
        name: "tokenIds",
        type: "uint256[]",
        internalType: "uint256[]",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "fetchBoxScores",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "tokenId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "rowScore",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "colScore",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "fetchContestCols",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "",
        type: "uint8[]",
        internalType: "uint8[]",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "fetchContestRows",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "",
        type: "uint8[]",
        internalType: "uint8[]",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "fetchFreshGameScores",
    inputs: [
      {
        name: "",
        type: "uint64",
        internalType: "uint64",
      },
      {
        name: "",
        type: "uint32",
        internalType: "uint32",
      },
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32",
      },
      {
        name: "gameId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "fetchFreshScoreChanges",
    inputs: [
      {
        name: "",
        type: "uint64",
        internalType: "uint64",
      },
      {
        name: "",
        type: "uint32",
        internalType: "uint32",
      },
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32",
      },
      {
        name: "gameId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "fetchRandomValues",
    inputs: [
      {
        name: "_contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [],
    stateMutability: "payable",
  },
  {
    type: "function",
    name: "firstContestId",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "fulfillRandomNumbers",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "rows",
        type: "uint8[]",
        internalType: "uint8[]",
      },
      {
        name: "cols",
        type: "uint8[]",
        internalType: "uint8[]",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "fundRandomness",
    inputs: [],
    outputs: [],
    stateMutability: "payable",
  },
  {
    type: "function",
    name: "gameHasContest",
    inputs: [
      {
        name: "gameId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "active",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "gameKickoff",
    inputs: [
      {
        name: "gameId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "kickoff",
        type: "uint64",
        internalType: "uint64",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "gameScoreOracle",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "address",
        internalType: "contract GameScoreOracle",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getBoxOwner",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "rowScore",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "colScore",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "",
        type: "address",
        internalType: "address",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getContestData",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "",
        type: "tuple",
        internalType: "struct IContestTypes.ContestView",
        components: [
          {
            name: "id",
            type: "uint256",
            internalType: "uint256",
          },
          {
            name: "gameId",
            type: "uint256",
            internalType: "uint256",
          },
          {
            name: "creator",
            type: "address",
            internalType: "address",
          },
          {
            name: "rows",
            type: "uint8[]",
            internalType: "uint8[]",
          },
          {
            name: "cols",
            type: "uint8[]",
            internalType: "uint8[]",
          },
          {
            name: "boxCost",
            type: "tuple",
            internalType: "struct IContestTypes.Cost",
            components: [
              {
                name: "currency",
                type: "address",
                internalType: "address",
              },
              {
                name: "amount",
                type: "uint256",
                internalType: "uint256",
              },
            ],
          },
          {
            name: "boxesCanBeClaimed",
            type: "bool",
            internalType: "bool",
          },
          {
            name: "payoutsPaid",
            type: "tuple",
            internalType: "struct IContestTypes.PayoutTrackerView",
            components: [
              {
                name: "totalPayoutsMade",
                type: "uint256",
                internalType: "uint256",
              },
              {
                name: "totalAmountPaid",
                type: "uint256",
                internalType: "uint256",
              },
            ],
          },
          {
            name: "totalRewards",
            type: "uint256",
            internalType: "uint256",
          },
          {
            name: "boxesClaimed",
            type: "uint256",
            internalType: "uint256",
          },
          {
            name: "randomValues",
            type: "uint256[]",
            internalType: "uint256[]",
          },
          {
            name: "randomValuesSet",
            type: "bool",
            internalType: "bool",
          },
          {
            name: "title",
            type: "string",
            internalType: "string",
          },
          {
            name: "description",
            type: "string",
            internalType: "string",
          },
          {
            name: "payoutStrategy",
            type: "address",
            internalType: "address",
          },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getGameScores",
    inputs: [
      {
        name: "gameId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "",
        type: "tuple",
        internalType: "struct IContestTypes.GameScore",
        components: [
          {
            name: "id",
            type: "uint256",
            internalType: "uint256",
          },
          {
            name: "homeQ1LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "homeQ2LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "homeQ3LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "homeFLastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "awayQ1LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "awayQ2LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "awayQ3LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "awayFLastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "qComplete",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "requestInProgress",
            type: "bool",
            internalType: "bool",
          },
          {
            name: "gameCompleted",
            type: "bool",
            internalType: "bool",
          },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getPayoutStats",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "totalPayoutsMade",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "totalAmountPaid",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getTokenIdContestNumber",
    inputs: [
      {
        name: "tokenId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "pure",
  },
  {
    type: "function",
    name: "getWinningQuarters",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "rowScore",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "colScore",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "gameScores",
        type: "tuple",
        internalType: "struct IContestTypes.GameScore",
        components: [
          {
            name: "id",
            type: "uint256",
            internalType: "uint256",
          },
          {
            name: "homeQ1LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "homeQ2LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "homeQ3LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "homeFLastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "awayQ1LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "awayQ2LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "awayQ3LastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "awayFLastDigit",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "qComplete",
            type: "uint8",
            internalType: "uint8",
          },
          {
            name: "requestInProgress",
            type: "bool",
            internalType: "bool",
          },
          {
            name: "gameCompleted",
            type: "bool",
            internalType: "bool",
          },
        ],
      },
    ],
    outputs: [
      {
        name: "",
        type: "uint8[]",
        internalType: "uint8[]",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "gridFilled",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "filled",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "hasUnclaimedRewards",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "quarter",
        type: "uint8",
        internalType: "uint8",
      },
    ],
    outputs: [
      {
        name: "",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "isPayoutMade",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "payoutId",
        type: "bytes32",
        internalType: "bytes32",
      },
    ],
    outputs: [
      {
        name: "",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "isRandomValuesSet",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "nextTokenId",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "onERC721Received",
    inputs: [
      {
        name: "",
        type: "address",
        internalType: "address",
      },
      {
        name: "from",
        type: "address",
        internalType: "address",
      },
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "",
        type: "bytes",
        internalType: "bytes",
      },
    ],
    outputs: [
      {
        name: "",
        type: "bytes4",
        internalType: "bytes4",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "oracleGasLimit",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint32",
        internalType: "uint32",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "oracleJobId",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "bytes32",
        internalType: "bytes32",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "oracleSubscriptionId",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint64",
        internalType: "uint64",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "owed",
    inputs: [
      {
        name: "account",
        type: "address",
        internalType: "address",
      },
      {
        name: "currency",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [
      {
        name: "amount",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "owner",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "address",
        internalType: "address",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "processPayouts",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "quarterPaid",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "quarter",
        type: "uint8",
        internalType: "uint8",
      },
    ],
    outputs: [
      {
        name: "paid",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "randomNumbers",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "address",
        internalType: "contract RandomNumbers",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "randomValuesAssignedAt",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "timestamp",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "randomValuesRequestedAt",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "timestamp",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "randomnessFund",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "refundMode",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "refunding",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "refundUnreportedContest",
    inputs: [
      {
        name: "tokenIds",
        type: "uint256[]",
        internalType: "uint256[]",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "releaseBoxes",
    inputs: [
      {
        name: "tokenIds",
        type: "uint256[]",
        internalType: "uint256[]",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "reopenContest",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "reopenedAt",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "timestamp",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "setApprovedStrategy",
    inputs: [
      {
        name: "strategy",
        type: "address",
        internalType: "address",
      },
      {
        name: "approved",
        type: "bool",
        internalType: "bool",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setGameKickoffs",
    inputs: [
      {
        name: "ids",
        type: "uint256[]",
        internalType: "uint256[]",
      },
      {
        name: "times",
        type: "uint64[]",
        internalType: "uint64[]",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setGameScoreOracle",
    inputs: [
      {
        name: "gameScoreOracle_",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setOracleRequestConfig",
    inputs: [
      {
        name: "subscriptionId",
        type: "uint64",
        internalType: "uint64",
      },
      {
        name: "gasLimit",
        type: "uint32",
        internalType: "uint32",
      },
      {
        name: "jobId",
        type: "bytes32",
        internalType: "bytes32",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setRandomNumbers",
    inputs: [
      {
        name: "randomNumbers_",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "setTreasury",
    inputs: [
      {
        name: "treasury_",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "soldBoxesAtLock",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "count",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "sweepUnsoldRemainder",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "transferOwnership",
    inputs: [
      {
        name: "to",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "treasury",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "address",
        internalType: "address",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "treasuryFeePaid",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "paid",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "unsoldRemainderSwept",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "swept",
        type: "bool",
        internalType: "bool",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "unsoldShareClaimed",
    inputs: [
      {
        name: "tokenId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "amount",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "unsoldWinnings",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    outputs: [
      {
        name: "amount",
        type: "uint256",
        internalType: "uint256",
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "updateContestInfoInternal",
    inputs: [
      {
        name: "_contestId",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "_newTitle",
        type: "string",
        internalType: "string",
      },
      {
        name: "_newDescription",
        type: "string",
        internalType: "string",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "withdrawOwed",
    inputs: [
      {
        name: "currency",
        type: "address",
        internalType: "address",
      },
      {
        name: "to",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "withdrawOwedFor",
    inputs: [
      {
        name: "account",
        type: "address",
        internalType: "address",
      },
      {
        name: "currency",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "withdrawRandomnessFund",
    inputs: [
      {
        name: "amount",
        type: "uint256",
        internalType: "uint256",
      },
      {
        name: "to",
        type: "address",
        internalType: "address",
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "event",
    name: "BoxClaimed",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: false,
        internalType: "uint256",
      },
      {
        name: "tokenId",
        type: "uint256",
        indexed: false,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "BoxReleased",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "tokenId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "owner",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "refund",
        type: "uint256",
        indexed: false,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "ContestCancelled",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "remaining",
        type: "uint256",
        indexed: false,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "ContestCreated",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "creator",
        type: "address",
        indexed: true,
        internalType: "address",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "ContestReopened",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "GameKickoffSet",
    inputs: [
      {
        name: "gameId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "kickoff",
        type: "uint64",
        indexed: false,
        internalType: "uint64",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "GameScoreError",
    inputs: [
      {
        name: "gameId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "error",
        type: "bytes",
        indexed: false,
        internalType: "bytes",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "GameScoresRequested",
    inputs: [
      {
        name: "gameId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "requestId",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "GameScoresUpdated",
    inputs: [
      {
        name: "gameId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "requestId",
        type: "bytes32",
        indexed: false,
        internalType: "bytes32",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "OwedWithdrawn",
    inputs: [
      {
        name: "account",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "currency",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "to",
        type: "address",
        indexed: false,
        internalType: "address",
      },
      {
        name: "amount",
        type: "uint256",
        indexed: false,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "OwnershipTransferRequested",
    inputs: [
      {
        name: "from",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "to",
        type: "address",
        indexed: true,
        internalType: "address",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "OwnershipTransferred",
    inputs: [
      {
        name: "from",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "to",
        type: "address",
        indexed: true,
        internalType: "address",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "PayoutOwed",
    inputs: [
      {
        name: "account",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "currency",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "amount",
        type: "uint256",
        indexed: false,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "RandomnessFunded",
    inputs: [
      {
        name: "from",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "amount",
        type: "uint256",
        indexed: false,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "RefundModeStarted",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "ScoresAssigned",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "ScoresRequested",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "StrategyApprovalSet",
    inputs: [
      {
        name: "strategy",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "approved",
        type: "bool",
        indexed: false,
        internalType: "bool",
      },
    ],
    anonymous: false,
  },
  {
    type: "event",
    name: "UnsoldShareClaimed",
    inputs: [
      {
        name: "contestId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "tokenId",
        type: "uint256",
        indexed: true,
        internalType: "uint256",
      },
      {
        name: "owner",
        type: "address",
        indexed: true,
        internalType: "address",
      },
      {
        name: "amount",
        type: "uint256",
        indexed: false,
        internalType: "uint256",
      },
    ],
    anonymous: false,
  },
  {
    type: "error",
    name: "AddressEmptyCode",
    inputs: [
      {
        name: "target",
        type: "address",
        internalType: "address",
      },
    ],
  },
  {
    type: "error",
    name: "AddressInsufficientBalance",
    inputs: [
      {
        name: "account",
        type: "address",
        internalType: "address",
      },
    ],
  },
  {
    type: "error",
    name: "BoxAlreadyClaimed",
    inputs: [],
  },
  {
    type: "error",
    name: "BoxCostNotSet",
    inputs: [],
  },
  {
    type: "error",
    name: "BoxDoesNotExist",
    inputs: [],
  },
  {
    type: "error",
    name: "BoxNotInContest",
    inputs: [],
  },
  {
    type: "error",
    name: "BoxesCannotBeClaimed",
    inputs: [],
  },
  {
    type: "error",
    name: "BoxesCannotBeReleased",
    inputs: [],
  },
  {
    type: "error",
    name: "CallerNotContestCreator",
    inputs: [],
  },
  {
    type: "error",
    name: "CallerNotContestsManager",
    inputs: [],
  },
  {
    type: "error",
    name: "CallerNotRandomNumbers",
    inputs: [],
  },
  {
    type: "error",
    name: "ContestCannotBeReopened",
    inputs: [],
  },
  {
    type: "error",
    name: "CooldownNotMet",
    inputs: [],
  },
  {
    type: "error",
    name: "DescriptionTooLong",
    inputs: [],
  },
  {
    type: "error",
    name: "FailedInnerCall",
    inputs: [],
  },
  {
    type: "error",
    name: "FailedToSendETH",
    inputs: [],
  },
  {
    type: "error",
    name: "FirstContestIdTooLow",
    inputs: [],
  },
  {
    type: "error",
    name: "GameIdNotSet",
    inputs: [],
  },
  {
    type: "error",
    name: "InsufficientGas",
    inputs: [],
  },
  {
    type: "error",
    name: "InsufficientPayment",
    inputs: [],
  },
  {
    type: "error",
    name: "InvalidKickoff",
    inputs: [],
  },
  {
    type: "error",
    name: "InvalidPayoutStrategy",
    inputs: [],
  },
  {
    type: "error",
    name: "InvalidPlayer",
    inputs: [],
  },
  {
    type: "error",
    name: "NoBoxesProvided",
    inputs: [],
  },
  {
    type: "error",
    name: "NotBoxOwner",
    inputs: [],
  },
  {
    type: "error",
    name: "NothingOwed",
    inputs: [],
  },
  {
    type: "error",
    name: "PayoutAlreadyMade",
    inputs: [],
  },
  {
    type: "error",
    name: "PayoutCalculationFailed",
    inputs: [],
  },
  {
    type: "error",
    name: "RandomValuesAlreadyFetched",
    inputs: [],
  },
  {
    type: "error",
    name: "ReentrancyGuardReentrantCall",
    inputs: [],
  },
  {
    type: "error",
    name: "RefundNotAvailable",
    inputs: [],
  },
  {
    type: "error",
    name: "ReopenGraceActive",
    inputs: [],
  },
  {
    type: "error",
    name: "RewardsNotClaimable",
    inputs: [],
  },
  {
    type: "error",
    name: "SafeERC20FailedOperation",
    inputs: [
      {
        name: "token",
        type: "address",
        internalType: "address",
      },
    ],
  },
  {
    type: "error",
    name: "TitleTooLong",
    inputs: [],
  },
  {
    type: "error",
    name: "UnknownGame",
    inputs: [],
  },
  {
    type: "error",
    name: "UnsupportedToken",
    inputs: [],
  },
  {
    type: "error",
    name: "ZeroAddress",
    inputs: [],
  },
] as const satisfies Abi;

export const abi: Abi = typedContestsAbi;
