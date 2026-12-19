// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {IPayoutStrategy} from "./IPayoutStrategy.sol";
import {GameScoreOracle} from "./GameScoreOracle.sol";

/**
 * @title ScoreChangesPayoutStrategy
 * @dev Implements a payout strategy that pays out on both score changes and quarters
 *
 * Total Pot Distribution:
 * - 50% for Score Changes: Divided evenly among all score change winners
 * - 50% for Quarters:
 *   - Q1: 7.5% (15% of the 50% quarter allocation)
 *   - Q2: 10%  (20% of the 50% quarter allocation)
 *   - Q3: 7.5% (15% of the 50% quarter allocation)
 *   - Q4: 25%  (50% of the 50% quarter allocation)
 *
 * IMPORTANT: This strategy requires the game to be completely finished before
 * any payouts can be processed. This ensures fair distribution of score change
 * payouts since we need to know the total number of score changes.
 *
 * Note: If a box wins both a quarter and a score change, they get both payouts
 */
contract ScoreChangesPayoutStrategy is IPayoutStrategy {
    // Split: 50% for score changes, 50% for quarters
    uint256 public constant SCORE_CHANGES_ALLOCATION_BPS = 500;  // 50%
    uint256 public constant QUARTERS_ALLOCATION_BPS = 500;       // 50%

    // Quarter payout percentages within the quarter allocation (basis points)
    uint256 public constant Q1_QUARTER_BPS = 150;  // 15% of quarter allocation = 7.5% of total
    uint256 public constant Q2_QUARTER_BPS = 200;  // 20% of quarter allocation = 10% of total
    uint256 public constant Q3_QUARTER_BPS = 150;  // 15% of quarter allocation = 7.5% of total
    uint256 public constant Q4_QUARTER_BPS = 500;  // 50% of quarter allocation = 25% of total

    uint256 public constant BASIS_POINTS_DENOMINATOR = 1000;

    /**
     * @dev Calculate payouts for both score changes and quarters
     * Note: This function should only be called when the game is completely finished
     * (qComplete >= 100) to ensure fair score change payout calculation
     */
    function calculatePayouts(
        uint256 contestId,
        uint256 gameId,
        uint256 totalPot,
        GameScoreOracle gameScoreOracle,
        function(uint256, uint256, uint256) external view returns (address) getBoxOwner
    ) external view override returns (PayoutInfo[] memory payouts) {
        (bool ready,) = _validate(gameId, gameScoreOracle);
        if (!ready) return new PayoutInfo[](0);

        (
            uint8 homeQ1LastDigit,
            uint8 homeQ2LastDigit,
            uint8 homeQ3LastDigit,
            uint8 homeFLastDigit,
            uint8 awayQ1LastDigit,
            uint8 awayQ2LastDigit,
            uint8 awayQ3LastDigit,
            uint8 awayFLastDigit,
            ,
        ) = gameScoreOracle.getGameScores(gameId);

        GameScoreOracle.ScoreChangeEvent[] memory scoreChanges = gameScoreOracle.getScoreChanges(gameId);
        uint256 n = scoreChanges.length;

        // the game is complete here, so all four quarters are paid with the score changes
        payouts = new PayoutInfo[](n + 4);

        uint256 scoreChangeAllocation = (totalPot * SCORE_CHANGES_ALLOCATION_BPS) / BASIS_POINTS_DENOMINATOR;
        uint256 perScoreChangePayout = scoreChangeAllocation / n;
        for (uint256 i = 0; i < n; i++) {
            GameScoreOracle.ScoreChangeEvent memory change = scoreChanges[i];
            // the last score change takes the rounding remainder of the allocation
            uint256 amount = i == n - 1 ? scoreChangeAllocation - perScoreChangePayout * (n - 1) : perScoreChangePayout;
            payouts[i] = PayoutInfo({
                winner: getBoxOwner(contestId, change.homeLastDigit, change.awayLastDigit),
                amount: amount,
                reason: string(abi.encodePacked("Score Change #", _toString(i + 1))),
                quarter: 0, // Score changes are not quarter-specific
                eventIndex: i
            });
        }

        // quarter shares in one step each (no divide-before-multiply); the final
        // takes everything left so the whole pot is paid
        uint256 denominator = BASIS_POINTS_DENOMINATOR * BASIS_POINTS_DENOMINATOR;
        uint256 q1 = (totalPot * QUARTERS_ALLOCATION_BPS * Q1_QUARTER_BPS) / denominator;
        uint256 q2 = (totalPot * QUARTERS_ALLOCATION_BPS * Q2_QUARTER_BPS) / denominator;
        uint256 q3 = (totalPot * QUARTERS_ALLOCATION_BPS * Q3_QUARTER_BPS) / denominator;
        uint256 q4 = totalPot - scoreChangeAllocation - q1 - q2 - q3;

        payouts[n] = _quarterPayout(contestId, getBoxOwner, homeQ1LastDigit, awayQ1LastDigit, q1, 1, "Q1 Winner");
        payouts[n + 1] = _quarterPayout(contestId, getBoxOwner, homeQ2LastDigit, awayQ2LastDigit, q2, 2, "Q2 Winner");
        payouts[n + 2] = _quarterPayout(contestId, getBoxOwner, homeQ3LastDigit, awayQ3LastDigit, q3, 3, "Q3 Winner");
        payouts[n + 3] = _quarterPayout(contestId, getBoxOwner, homeFLastDigit, awayFLastDigit, q4, 4, "Final Winner");
    }

    function _quarterPayout(
        uint256 contestId,
        function(uint256, uint256, uint256) external view returns (address) getBoxOwner,
        uint8 homeLastDigit,
        uint8 awayLastDigit,
        uint256 amount,
        uint8 quarter,
        string memory reason
    ) internal view returns (PayoutInfo memory) {
        return PayoutInfo({
            winner: getBoxOwner(contestId, homeLastDigit, awayLastDigit),
            amount: amount,
            reason: reason,
            quarter: quarter,
            eventIndex: 0
        });
    }

    /**
     * @dev Get the human-readable name of this payout strategy
     */
    function getStrategyName() external pure override returns (string memory) {
        return "Score Changes + Quarters";
    }

    /**
     * @dev Get the type identifier for this payout strategy
     */
    function getStrategyType() external pure override returns (bytes32) {
        return keccak256("SCORE_CHANGES_QUARTERS");
    }

    /**
     * @dev This strategy requires score change data
     */
    function requiresScoreChanges() external pure override returns (bool) {
        return true;
    }

    /**
     * @dev Validate that the game state is ready for payout calculation
     * For score changes strategy, we require the game to be completely finished
     * to ensure we know the total number of score changes for fair distribution
     */
    function validateGameState(
        uint256 gameId,
        GameScoreOracle gameScoreOracle
    ) external view override returns (bool isValid, string memory reason) {
        return _validate(gameId, gameScoreOracle);
    }

    /**
     * Gate on stored data only: the game must be final and the score-change
     * list must have been stored, so the count and the events agree.
     */
    function _validate(
        uint256 gameId,
        GameScoreOracle gameScoreOracle
    ) internal view returns (bool, string memory) {
        if (!gameScoreOracle.isGameCompleted(gameId)) {
            return (false, "Game must be officially completed for score change payouts");
        }
        (,,,,,,,, uint8 qComplete,) = gameScoreOracle.getGameScores(gameId);
        if (qComplete != 100) {
            return (false, "Final score not recorded yet");
        }
        if (!gameScoreOracle.areScoreChangesAvailable(gameId) || gameScoreOracle.getTotalScoreChanges(gameId) == 0) {
            return (false, "No score changes recorded yet");
        }
        return (true, "");
    }

    /**
     * @dev Get the allocation percentages for this strategy
     * @return scoreChangesAllocation Percentage allocated to score changes (in BPS)
     * @return quartersAllocation Percentage allocated to quarters (in BPS)
     */
    function getAllocationPercentages() external pure returns (uint256 scoreChangesAllocation, uint256 quartersAllocation) {
        return (SCORE_CHANGES_ALLOCATION_BPS, QUARTERS_ALLOCATION_BPS);
    }

    /**
     * @dev Get the payout percentage for a specific quarter within the quarter allocation
     * @param quarter The quarter (1-4)
     * @return bps The payout percentage in basis points (within the quarter allocation)
     */
    function getQuarterPayoutBps(uint8 quarter) external pure returns (uint256 bps) {
        if (quarter == 1) return Q1_QUARTER_BPS;
        if (quarter == 2) return Q2_QUARTER_BPS;
        if (quarter == 3) return Q3_QUARTER_BPS;
        if (quarter == 4) return Q4_QUARTER_BPS;
        return 0;
    }

    /**
     * @dev Convert a uint256 to string (simple implementation for small numbers)
     */
    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) {
            return "0";
        }
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + uint256(value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
