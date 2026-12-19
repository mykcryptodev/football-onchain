// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {IPayoutStrategy} from "./IPayoutStrategy.sol";
import {GameScoreOracle} from "./GameScoreOracle.sol";

/**
 * @title QuartersOnlyPayoutStrategy
 * @dev Implements a payout strategy that only pays out at the end of each quarter
 *
 * Payout Distribution:
 * - Q1: 15% of total pot
 * - Q2: 20% of total pot
 * - Q3: 15% of total pot
 * - Q4: 50% of total pot
 */
contract QuartersOnlyPayoutStrategy is IPayoutStrategy {
    // Payout percentages (in basis points, where 1000 = 100%)
    uint256 public constant Q1_PAYOUT_BPS = 150;  // 15%
    uint256 public constant Q2_PAYOUT_BPS = 200;  // 20%
    uint256 public constant Q3_PAYOUT_BPS = 150;  // 15%
    uint256 public constant Q4_PAYOUT_BPS = 500;  // 50%
    uint256 public constant BASIS_POINTS_DENOMINATOR = 1000;

    /**
     * @dev Calculate payouts for quarters only
     */
    function calculatePayouts(
        uint256 contestId,
        uint256 gameId,
        uint256 totalPot,
        GameScoreOracle gameScoreOracle,
        function(uint256, uint256, uint256) external view returns (address) getBoxOwner
    ) external view override returns (PayoutInfo[] memory payouts) {
        (
            uint8 homeQ1LastDigit,
            uint8 homeQ2LastDigit,
            uint8 homeQ3LastDigit,
            uint8 homeFLastDigit,
            uint8 awayQ1LastDigit,
            uint8 awayQ2LastDigit,
            uint8 awayQ3LastDigit,
            uint8 awayFLastDigit,
            uint8 qComplete,
        ) = gameScoreOracle.getGameScores(gameId);
        if (!_isValidState(qComplete, gameScoreOracle.isGameCompleted(gameId))) {
            return new PayoutInfo[](0);
        }

        // quarters 1-3 pay as they complete; the final pays only on a completed game
        uint8 payoutCount = qComplete >= 100 ? 4 : (qComplete > 3 ? 3 : qComplete);
        payouts = new PayoutInfo[](payoutCount);

        uint256 q1 = (totalPot * Q1_PAYOUT_BPS) / BASIS_POINTS_DENOMINATOR;
        uint256 q2 = (totalPot * Q2_PAYOUT_BPS) / BASIS_POINTS_DENOMINATOR;
        uint256 q3 = (totalPot * Q3_PAYOUT_BPS) / BASIS_POINTS_DENOMINATOR;
        // the final takes whatever rounding left over so the whole pot is paid
        uint256 q4 = totalPot - q1 - q2 - q3;

        if (payoutCount >= 1) payouts[0] = _payout(contestId, getBoxOwner, homeQ1LastDigit, awayQ1LastDigit, q1, 1, "Q1 Winner");
        if (payoutCount >= 2) payouts[1] = _payout(contestId, getBoxOwner, homeQ2LastDigit, awayQ2LastDigit, q2, 2, "Q2 Winner");
        if (payoutCount >= 3) payouts[2] = _payout(contestId, getBoxOwner, homeQ3LastDigit, awayQ3LastDigit, q3, 3, "Q3 Winner");
        if (payoutCount == 4) payouts[3] = _payout(contestId, getBoxOwner, homeFLastDigit, awayFLastDigit, q4, 4, "Final Winner");
    }

    function _payout(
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
     * @dev qComplete is 1-4 while a game is in progress (4 = overtime) and 100 once
     * it is final. Anything else, or 100 without a completed game, is rejected.
     */
    function _isValidState(uint8 qComplete, bool gameCompleted) internal pure returns (bool) {
        if (qComplete == 0) return false;
        // a completed game must report the final state
        if (gameCompleted && qComplete != 100) return false;
        if (qComplete <= 4) return true;
        return qComplete == 100 && gameCompleted;
    }

    /**
     * @dev Get the human-readable name of this payout strategy
     */
    function getStrategyName() external pure override returns (string memory) {
        return "Quarters Only";
    }

    /**
     * @dev Get the type identifier for this payout strategy
     */
    function getStrategyType() external pure override returns (bytes32) {
        return keccak256("QUARTERS_ONLY");
    }

    /**
     * @dev This strategy does not require score change data
     */
    function requiresScoreChanges() external pure override returns (bool) {
        return false;
    }

    /**
     * @dev Validate that the game state is ready for payout calculation
     */
    function validateGameState(
        uint256 gameId,
        GameScoreOracle gameScoreOracle
    ) external view override returns (bool isValid, string memory reason) {
        // gate on stored score data, not on a request flag anyone can set
        (,,,,,,,, uint8 qComplete,) = gameScoreOracle.getGameScores(gameId);
        if (qComplete == 0) {
            return (false, "No quarters completed yet");
        }
        if (!_isValidState(qComplete, gameScoreOracle.isGameCompleted(gameId))) {
            return (false, "Invalid quarter state");
        }
        return (true, "");
    }

    /**
     * @dev Get the payout percentage for a specific quarter
     * @param quarter The quarter (1-4)
     * @return bps The payout percentage in basis points
     */
    function getQuarterPayoutBps(uint8 quarter) external pure returns (uint256 bps) {
        if (quarter == 1) return Q1_PAYOUT_BPS;
        if (quarter == 2) return Q2_PAYOUT_BPS;
        if (quarter == 3) return Q3_PAYOUT_BPS;
        if (quarter == 4) return Q4_PAYOUT_BPS;
        return 0;
    }
}
