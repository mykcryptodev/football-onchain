// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "../src/Contests.sol";
import "../src/Boxes.sol";
import "../src/GameScoreOracle.sol";
import "../src/ContestsManager.sol";
import "../src/QuartersOnlyPayoutStrategy.sol";
import "../src/ScoreChangesPayoutStrategy.sol";
import "../src/IPayoutStrategy.sol";
import "./DummyVRF.sol";
import "./DummyRandomNumbers.sol";
import "./MockERC20.sol";

/// Strategy that tries to pay the whole contract balance to one address (audit C-1).
contract DrainStrategy is IPayoutStrategy {
    address public attacker;
    constructor(address a) { attacker = a; }
    function calculatePayouts(uint256, uint256, uint256, GameScoreOracle, function(uint256, uint256, uint256) external view returns (address))
        external view returns (PayoutInfo[] memory p)
    {
        p = new PayoutInfo[](1);
        p[0] = PayoutInfo({winner: attacker, amount: address(msg.sender).balance, reason: "x", quarter: 0, eventIndex: 0});
    }
    function getStrategyName() external pure returns (string memory) { return "drain"; }
    function getStrategyType() external pure returns (bytes32) { return keccak256("DRAIN"); }
    function requiresScoreChanges() external pure returns (bool) { return false; }
    function validateGameState(uint256, GameScoreOracle) external pure returns (bool, string memory) { return (true, ""); }
}

/// Rejects ETH (audit H-1).
contract Rejecter {
    receive() external payable { revert("no"); }
}

contract ReturnBomb {
    receive() external payable {
        uint256 n = 512 * gasleft();
        uint256 x = n;
        uint256 y = (x + 1) / 2;
        while (y < x) { x = y; y = (x + n / x) / 2; }
        uint256 size = x * 9 / 10 * 32;
        assembly { revert(0, size) }
    }
}

/// Takes a 1% fee on every transfer (audit M-6).
contract FeeToken is ERC20 {
    constructor() ERC20("Fee", "FEE") {}
    function mint(address to, uint256 a) external { _mint(to, a); }
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0xdead), fee);
            super._update(from, to, value - fee);
        } else {
            super._update(from, to, value);
        }
    }
}

/// Reverts on transfers to a blocked address and on zero-value transfers (audit H-1, L-7).
contract BlockingToken is ERC20 {
    mapping(address => bool) public blocked;
    constructor() ERC20("Block", "BLK") {}
    function mint(address to, uint256 a) external { _mint(to, a); }
    function setBlocked(address a, bool b) external { blocked[a] = b; }
    function _update(address from, address to, uint256 value) internal override {
        require(!blocked[to], "blocked");
        require(value > 0 || from == address(0), "zero");
        super._update(from, to, value);
    }
}

/// Stands in for RandomNumbers and records the contest state seen during the request (audit L-4).
contract ProbeRandomNumbers {
    Contests public contests;
    bool public sawOpen = true;
    constructor(Contests c) { contests = c; }
    function getCurrentRequestPrice() external pure returns (uint256) { return 0; }
    function requestRandomNumbers(uint256 contestId, address) external payable {
        sawOpen = contests.getContestData(contestId).boxesCanBeClaimed;
    }
}

contract ShuffleHarness is DummyRandomNumbers {
    constructor(address w) DummyRandomNumbers(w) {}
    function shuffle(uint256 r) external view returns (uint8[] memory) { return _shuffleScores(r); }
}

contract AuditFixesTest is Test {
    Contests contests;
    Boxes boxes;
    GameScoreOracle oracle;
    ContestsManager manager;
    DummyRandomNumbers rn;
    DummyVRF vrf;
    QuartersOnlyPayoutStrategy quarters;
    ScoreChangesPayoutStrategy scoreChanges;

    address treasury = address(0xFEE);
    address creator = address(0xC0);
    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    address carol = address(0xCA201);

    uint256 constant COST = 0.01 ether;
    uint256 constant VRF_FEE = 0.001 ether;
    uint256 constant GAME = 401772510;

    function setUp() public {
        vrf = new DummyVRF();
        boxes = new Boxes();
        manager = new ContestsManager();
        oracle = new GameScoreOracle(address(vrf));
        rn = new DummyRandomNumbers(address(vrf));
        quarters = new QuartersOnlyPayoutStrategy();
        scoreChanges = new ScoreChangesPayoutStrategy();
        contests = new Contests(treasury, boxes, oracle, manager, rn, 0);
        boxes.setContests(contests);
        rn.setContests(address(contests));
        manager.setContestStorage(address(contests));
        contests.setApprovedStrategy(address(quarters), true);
        contests.setApprovedStrategy(address(scoreChanges), true);
        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
        vm.deal(carol, 100 ether);
        vm.deal(creator, 100 ether);
    }

    // ---------- helpers ----------

    function _create(address currency, uint256 cost, address strategy) internal returns (uint256 id) {
        id = contests.contestIdCounter();
        vm.prank(creator);
        contests.createContest(GAME, cost, currency, "t", "d", strategy);
    }

    function _ids(uint256 id, uint256 from, uint256 count) internal pure returns (uint256[] memory ids) {
        ids = new uint256[](count);
        for (uint256 i = 0; i < count; i++) ids[i] = id * 100 + from + i;
    }

    function _claim(address who, uint256 id, uint256 from, uint256 count) internal {
        vm.prank(who);
        contests.claimBoxes{value: COST * count}(_ids(id, from, count), who);
    }

    function _assign(uint256 id) internal {
        uint8[] memory d = new uint8[](10);
        for (uint8 i = 0; i < 10; i++) d[i] = i;
        vm.prank(address(rn));
        contests.fulfillRandomNumbers(id, d, d);
    }

    function _lockAndAssign(uint256 id) internal {
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(id);
        _assign(id);
    }

    function _mockScores(uint8 home, uint8 away, uint8 qComplete, bool completed) internal {
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getGameScores.selector),
            abi.encode(home, home, home, home, away, away, away, away, qComplete, false));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.isGameCompleted.selector), abi.encode(completed));
    }

    // ---------- C-1 ----------

    function testUnapprovedStrategyRejected() public {
        DrainStrategy evil = new DrainStrategy(bob);
        vm.prank(bob);
        vm.expectRevert(Contests.InvalidPayoutStrategy.selector);
        contests.createContest(GAME, 1, address(0), "x", "d", address(evil));
    }

    function testOnlyOwnerApprovesStrategies() public {
        vm.prank(bob);
        vm.expectRevert();
        contests.setApprovedStrategy(address(0x1234), true);
    }

    function testPayoutsCappedAtContestPot() public {
        // even an approved strategy that over-pays cannot reach other contests' funds
        DrainStrategy evil = new DrainStrategy(bob);
        contests.setApprovedStrategy(address(evil), true);
        uint256 honest = _create(address(0), COST, address(quarters));
        _claim(alice, honest, 0, 50); // 0.5 ETH held for an honest contest

        uint256 id = _create(address(0), COST, address(evil));
        _claim(bob, id, 0, 1);
        _lockAndAssign(id);
        _mockScores(1, 1, 100, true);
        uint256 before = bob.balance;
        contests.processPayouts(id);
        uint256 pot = COST - COST * 20 / 1000;
        assertEq(bob.balance - before, pot, "attacker gets at most this contest's pot");
        assertEq(address(contests).balance, 50 * COST, "honest contest funds untouched");
    }

    function testPendingRequestCannotResetTimeout() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 1);
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(id);
        uint256 requested = contests.randomValuesRequestedAt(id);
        vm.warp(block.timestamp + 30 minutes);
        vm.prank(creator);
        vm.expectRevert(Contests.BoxesCannotBeClaimed.selector);
        contests.fetchRandomValues{value: VRF_FEE}(id);
        assertEq(contests.randomValuesRequestedAt(id), requested);
    }

    function testCreateSkipsLegacyGridMintedDuringMigration() public {
        uint256 first = contests.contestIdCounter();
        vm.startPrank(address(contests));
        for (uint256 i; i < 100; ++i) boxes.mint(first * 100 + i);
        vm.stopPrank();
        vm.prank(creator);
        contests.createContest(GAME, COST, address(0), "x", "d", address(quarters));
        assertEq(contests.contestIdCounter(), first + 2);
        assertEq(contests.getContestData(first + 1).creator, creator);
    }

    // ---------- H-1 ----------

    function testEthWinnerThatRejectsIsCreditedAndOthersPaid() public {
        uint256 id = _create(address(0), COST, address(quarters));
        Rejecter r = new Rejecter();
        // box 11 (row 1, col 1) goes to the rejecter; box 22 to alice
        vm.prank(alice);
        contests.claimBoxes{value: COST}(_ids(id, 11, 1), address(r));
        _claim(alice, id, 22, 1);
        _lockAndAssign(id);
        // Q1..Q3 digits 1/1 (rejecter), final 2/2 (alice)
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getGameScores.selector),
            abi.encode(uint8(1), uint8(1), uint8(1), uint8(2), uint8(1), uint8(1), uint8(1), uint8(2), uint8(100), false));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.isGameCompleted.selector), abi.encode(true));

        uint256 aliceBefore = alice.balance;
        contests.processPayouts(id);
        uint256 pot = 2 * COST - 2 * COST * 20 / 1000;
        uint256 q1 = pot * 150 / 1000; uint256 q2 = pot * 200 / 1000; uint256 q3 = pot * 150 / 1000;
        assertEq(alice.balance - aliceBefore, pot - q1 - q2 - q3, "final still paid");
        assertEq(contests.owed(address(r), address(0)), q1 + q2 + q3, "rejected amount credited");
        assertTrue(contests.treasuryFeePaid(id));

        // the rejecting wallet withdraws to another address
        vm.prank(address(r));
        contests.withdrawOwed(address(0), carol);
        assertEq(contests.owed(address(r), address(0)), 0);
        vm.prank(address(r));
        vm.expectRevert(Contests.NothingOwed.selector);
        contests.withdrawOwed(address(0), carol);
    }

    function testReturnBombCannotBlockOtherWinners() public {
        uint256 id = _create(address(0), COST, address(quarters));
        Rejecter r = Rejecter(payable(address(new ReturnBomb())));
        // box 11 (row 1, col 1) goes to the rejecter; box 22 to alice
        vm.prank(alice);
        contests.claimBoxes{value: COST}(_ids(id, 11, 1), address(r));
        _claim(alice, id, 22, 1);
        _lockAndAssign(id);
        // Q1..Q3 digits 1/1 (rejecter), final 2/2 (alice)
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getGameScores.selector),
            abi.encode(uint8(1), uint8(1), uint8(1), uint8(2), uint8(1), uint8(1), uint8(1), uint8(2), uint8(100), false));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.isGameCompleted.selector), abi.encode(true));

        uint256 aliceBefore = alice.balance;
        contests.processPayouts(id);
        uint256 pot = 2 * COST - 2 * COST * 20 / 1000;
        uint256 q1 = pot * 150 / 1000; uint256 q2 = pot * 200 / 1000; uint256 q3 = pot * 150 / 1000;
        assertEq(alice.balance - aliceBefore, pot - q1 - q2 - q3, "final still paid");
        assertEq(contests.owed(address(r), address(0)), q1 + q2 + q3, "rejected amount credited");
        assertTrue(contests.treasuryFeePaid(id));

        // the rejecting wallet withdraws to another address
        vm.prank(address(r));
        contests.withdrawOwed(address(0), carol);
        assertEq(contests.owed(address(r), address(0)), 0);
        vm.prank(address(r));
        vm.expectRevert(Contests.NothingOwed.selector);
        contests.withdrawOwed(address(0), carol);
    }

    function testErc20BlockedWinnerIsCredited() public {
        BlockingToken t = new BlockingToken();
        uint256 id = _create(address(t), 1e6, address(quarters));
        t.mint(alice, 1e6);
        vm.startPrank(alice);
        t.approve(address(contests), 1e6);
        contests.claimBoxes(_ids(id, 33, 1), alice);
        vm.stopPrank();
        _lockAndAssign(id);
        _mockScores(3, 3, 100, true);
        t.setBlocked(alice, true);
        contests.processPayouts(id);
        uint256 pot = 1e6 - 1e6 * 20 / 1000;
        assertEq(contests.owed(alice, address(t)), pot);
        vm.prank(alice);
        contests.withdrawOwed(address(t), bob);
        assertEq(t.balanceOf(bob), pot);
    }

    // ---------- H-2 ----------

    function testScheduleAuthorizationAndFreeze() public {
        uint256[] memory ids = new uint256[](2);
        uint64[] memory times = new uint64[](2);
        ids[0] = GAME; ids[1] = GAME + 1;
        times[0] = uint64(block.timestamp + 1 days); times[1] = times[0] + 1 days;
        vm.prank(alice);
        vm.expectRevert();
        contests.setGameKickoffs(ids, times);
        contests.setGameKickoffs(ids, times);
        times[0] += 1 hours;
        contests.setGameKickoffs(ids, times);
        assertEq(contests.gameKickoff(GAME + 1), times[1]);
        vm.warp(times[0]);
        times[0] += 1 days;
        vm.expectRevert(Contests.InvalidKickoff.selector);
        contests.setGameKickoffs(ids, times);
    }

    function testMissingScheduleAndZeroScoreReportBlockRefunds() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 1);
        _lockAndAssign(id);
        vm.warp(block.timestamp + 100 days);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.refundUnreportedContest(_ids(id, 0, 1));
        uint256[] memory ids = new uint256[](1);
        uint64[] memory times = new uint64[](1);
        ids[0] = GAME; times[0] = uint64(block.timestamp + 1 days);
        contests.setGameKickoffs(ids, times);
        vm.warp(times[0] + 30 days);
        bytes memory query = abi.encodeWithSignature("gameScores(uint256)", GAME);
        vm.mockCall(address(oracle), query, abi.encode(GAME, 100, false, true, 0, 0, 0));
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.refundUnreportedContest(_ids(id, 0, 1));
        vm.mockCallRevert(address(oracle), query, "offline");
        vm.expectRevert();
        contests.refundUnreportedContest(_ids(id, 0, 1));
        assertFalse(contests.refundMode(id));
    }

    function _scheduledGrid() internal returns (uint256 id, uint256 deadline) {
        id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 1);
        _claim(bob, id, 1, 1);
        _lockAndAssign(id);
        uint256[] memory ids = new uint256[](1);
        uint64[] memory times = new uint64[](1);
        ids[0] = GAME; times[0] = uint64(block.timestamp + 1 days);
        contests.setGameKickoffs(ids, times);
        deadline = times[0] + 30 days;
        vm.warp(times[0] + 1 hours);
    }

    function testBlankPregameRowDoesNotBlockRefund() public {
        (uint256 id, uint256 deadline) = _scheduledGrid();
        vm.warp(deadline);
        vm.mockCall(address(oracle), abi.encodeWithSignature("gameScores(uint256)", GAME),
            abi.encode(GAME, 0, false, false, 0, 0, 0));
        contests.refundUnreportedContest(_ids(id, 0, 1));
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.cancelContest(id);
    }

    function testFunctionsPregameRowDoesNotBlockRefund() public {
        // The Functions oracle stores period 0 - 1 as qComplete 255 before kickoff.
        (uint256 id, uint256 deadline) = _scheduledGrid();
        vm.warp(deadline);
        vm.mockCall(address(oracle), abi.encodeWithSignature("gameScores(uint256)", GAME),
            abi.encode(GAME, 255, false, false, 0, 0, 0));
        uint256 a = alice.balance;
        contests.refundUnreportedContest(_ids(id, 0, 1));
        assertEq(alice.balance - a, COST);
        assertTrue(contests.refundMode(id));
    }

    function testQuarterReportStillBlocksRefund() public {
        (uint256 id, uint256 deadline) = _scheduledGrid();
        vm.warp(deadline);
        vm.mockCall(address(oracle), abi.encodeWithSignature("gameScores(uint256)", GAME),
            abi.encode(GAME, 2, false, false, 0, 0, 0));
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.refundUnreportedContest(_ids(id, 0, 1));
    }

    function testScoreChangesZeroZeroFinalCanBeCancelled() public {
        uint256 id = _create(address(0), COST, address(scoreChanges));
        _claim(alice, id, 0, 1);
        _claim(bob, id, 1, 1);
        _lockAndAssign(id);
        uint256[] memory ids = new uint256[](1);
        uint64[] memory times = new uint64[](1);
        ids[0] = GAME; times[0] = uint64(block.timestamp + 1 days);
        contests.setGameKickoffs(ids, times);
        // 0-0 final: completed, but no score-change list will ever be stored
        _mockScores(0, 0, 100, true);
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.areScoreChangesAvailable.selector), abi.encode(false));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getTotalScoreChanges.selector), abi.encode(uint8(0)));
        vm.mockCall(address(oracle), abi.encodeWithSignature("gameScores(uint256)", GAME),
            abi.encode(GAME, 100, false, true, 0, 0, 0));
        vm.expectRevert(Contests.RewardsNotClaimable.selector);
        contests.processPayouts(id);
        vm.warp(times[0] + 30 days);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.refundUnreportedContest(_ids(id, 0, 1));
        uint256 a = alice.balance;
        uint256 b = bob.balance;
        contests.cancelContest(id);
        contests.distributeUnsoldShare(_ids(id, 0, 2));
        assertEq(alice.balance - a, COST);
        assertEq(bob.balance - b, COST);
        assertEq(address(contests).balance, 0);
    }

    function testScoreChangesFinalAwaitingListCannotBeCancelled() public {
        // audit 1328 L-1: a final whose score-change list is not stored yet is
        // payable later, so the owner must not be able to cancel it
        uint256 id = _create(address(0), COST, address(scoreChanges));
        _claim(alice, id, 0, 1);
        _lockAndAssign(id);
        uint256[] memory ids = new uint256[](1);
        uint64[] memory times = new uint64[](1);
        ids[0] = GAME; times[0] = uint64(block.timestamp + 1 days);
        contests.setGameKickoffs(ids, times);
        _mockScores(3, 7, 100, true);
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.areScoreChangesAvailable.selector), abi.encode(false));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getTotalScoreChanges.selector), abi.encode(uint8(9)));
        vm.warp(times[0] + 30 days);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.cancelContest(id);
    }

    function testCancelledAfterQ1KeepsWinningsAndSplitsOnlyBalance() public {
        (uint256 id, uint256 deadline) = _scheduledGrid();
        _mockScores(0, 0, 1, false);
        uint256 a = alice.balance;
        uint256 b = bob.balance;
        contests.processPayouts(id);
        uint256 q1 = alice.balance - a;
        assertGt(q1, 0);
        vm.warp(deadline - 1);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.cancelContest(id);
        vm.warp(deadline);
        vm.prank(carol);
        vm.expectRevert();
        contests.cancelContest(id);
        contests.cancelContest(id);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.cancelContest(id);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.refundUnreportedContest(_ids(id, 0, 1));
        _mockScores(0, 0, 100, true);
        vm.expectRevert(Contests.RewardsNotClaimable.selector);
        contests.processPayouts(id);
        vm.prank(carol);
        contests.distributeUnsoldShare(_ids(id, 0, 1));
        contests.distributeUnsoldShare(_ids(id, 0, 100));
        assertEq(alice.balance - a, q1 + (2 * COST - q1) / 2);
        assertEq(bob.balance - b, (2 * COST - q1) / 2);
        assertEq(address(contests).balance, 0);
        vm.expectRevert(Contests.NothingOwed.selector);
        contests.distributeUnsoldShare(_ids(id, 0, 2));
    }

    function testCancelPreservesPriorUnsoldCredits() public {
        (uint256 id, uint256 deadline) = _scheduledGrid();
        _mockScores(9, 9, 1, false);
        contests.processPayouts(id);
        uint256 a = alice.balance;
        uint256 b = bob.balance;
        contests.distributeUnsoldShare(_ids(id, 0, 1));
        vm.warp(deadline);
        contests.cancelContest(id);
        contests.distributeUnsoldShare(_ids(id, 0, 2));
        assertEq(alice.balance - a, COST);
        assertEq(bob.balance - b, COST);
    }

    function testCannotCancelFinalEvenIfUnpaid() public {
        (uint256 id, uint256 deadline) = _scheduledGrid();
        _mockScores(0, 0, 100, true);
        vm.warp(deadline);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.cancelContest(id);
    }

    function testIncompleteFinalCannotTriggerSweep() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 3);
        _lockAndAssign(id);
        _mockScores(1, 1, 3, true);
        vm.expectRevert(Contests.RewardsNotClaimable.selector);
        contests.processPayouts(id);
        vm.expectRevert(Contests.NothingOwed.selector);
        contests.sweepUnsoldRemainder(id);
    }

    function testQuartersRejectsOutOfRangeQComplete() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 1);
        _lockAndAssign(id);
        _mockScores(0, 0, 255, false);
        vm.expectRevert(Contests.RewardsNotClaimable.selector);
        contests.processPayouts(id);
        _mockScores(0, 0, 100, false); // final without a completed game
        vm.expectRevert(Contests.RewardsNotClaimable.selector);
        contests.processPayouts(id);
    }

    function testQuartersOvertimePaysOnlyFirstThree() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 1); // box 0 = digits 0/0
        _lockAndAssign(id);
        _mockScores(0, 0, 4, false);
        uint256 before = alice.balance;
        contests.processPayouts(id);
        uint256 pot = COST - COST * 20 / 1000;
        assertEq(alice.balance - before, pot * 150 / 1000 + pot * 200 / 1000 + pot * 150 / 1000);
        assertFalse(contests.treasuryFeePaid(id));
    }

    function testQuartersPaysWholePotWithRemainder() public {
        // pot chosen so the four percentage shares do not divide evenly
        uint256 id = _create(address(0), 7, address(quarters));
        vm.prank(alice);
        contests.claimBoxes{value: 7 * 100}(_ids(id, 0, 100), alice);
        _lockAndAssign(id);
        _mockScores(5, 5, 100, true);
        uint256 before = alice.balance;
        contests.processPayouts(id);
        uint256 total = 700;
        uint256 fee = total * 20 / 1000;
        assertEq(alice.balance - before, total - fee, "no rounding dust left behind");
        assertEq(address(contests).balance, 0);
    }

    // ---------- L-1 ----------

    function testScoreChangeCountDriftCannotOverpay() public {
        uint256 id = _create(address(0), COST, address(scoreChanges));
        _claim(alice, id, 0, 100);
        // a second contest's funds that must stay untouched
        uint256 other = _create(address(0), COST, address(quarters));
        _claim(bob, other, 0, 10);
        _lockAndAssign(id);
        _mockScores(1, 1, 100, true);
        GameScoreOracle.ScoreChangeEvent[] memory ev = new GameScoreOracle.ScoreChangeEvent[](3);
        for (uint256 i = 0; i < 3; i++) ev[i] = GameScoreOracle.ScoreChangeEvent(uint8(i), uint8(i));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getScoreChanges.selector), abi.encode(ev));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.areScoreChangesAvailable.selector), abi.encode(true));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getTotalScoreChanges.selector), abi.encode(uint8(3)));
        contests.processPayouts(id);
        uint256 pot = 100 * COST - 100 * COST * 20 / 1000;
        assertEq(contests.getContestData(id).payoutsPaid.totalAmountPaid, pot);

        // the oracle later reports one more score change
        GameScoreOracle.ScoreChangeEvent[] memory ev2 = new GameScoreOracle.ScoreChangeEvent[](4);
        for (uint256 i = 0; i < 4; i++) ev2[i] = GameScoreOracle.ScoreChangeEvent(uint8(i), uint8(i));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getScoreChanges.selector), abi.encode(ev2));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getTotalScoreChanges.selector), abi.encode(uint8(4)));
        contests.processPayouts(id);
        assertEq(contests.getContestData(id).payoutsPaid.totalAmountPaid, pot, "nothing beyond the pot");
        assertEq(address(contests).balance, 10 * COST, "other contest untouched");
    }

    function testScoreChangesRequiresStoredList() public {
        uint256 id = _create(address(0), COST, address(scoreChanges));
        _claim(alice, id, 0, 1);
        _lockAndAssign(id);
        _mockScores(1, 1, 100, true);
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getTotalScoreChanges.selector), abi.encode(uint8(5)));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.areScoreChangesAvailable.selector), abi.encode(false));
        vm.expectRevert(Contests.RewardsNotClaimable.selector);
        contests.processPayouts(id);
    }

    // ---------- M-1 ----------

    function testShuffleIsNotPositionBiased() public {
        ShuffleHarness h = new ShuffleHarness(address(vrf));
        uint256 n = 3000;
        uint256 zeroAtPos9;
        uint256 zeroAtPos5;
        for (uint256 i = 0; i < n; i++) {
            uint8[] memory s = h.shuffle(uint256(keccak256(abi.encode("seed", i))));
            if (s[9] == 0) zeroAtPos9++;
            if (s[5] == 0) zeroAtPos5++;
        }
        // fair is 10%; the old shuffle gave ~1.1% and ~23.5%
        assertGt(zeroAtPos9, n * 7 / 100);
        assertLt(zeroAtPos9, n * 13 / 100);
        assertGt(zeroAtPos5, n * 7 / 100);
        assertLt(zeroAtPos5, n * 13 / 100);
    }

    function testShuffleIsAPermutation() public {
        ShuffleHarness h = new ShuffleHarness(address(vrf));
        uint8[] memory s = h.shuffle(12345);
        uint256 seen;
        for (uint256 i = 0; i < 10; i++) seen |= 1 << s[i];
        assertEq(seen, 1023);
    }

    // ---------- M-3 ----------

    function testCannotClaimForContestsAddress() public {
        uint256 id = _create(address(0), COST, address(quarters));
        uint256[] memory ids = new uint256[](3);
        ids[0] = id * 100; ids[1] = id * 100; ids[2] = id * 100;
        vm.prank(bob);
        vm.expectRevert(Contests.InvalidPlayer.selector);
        contests.claimBoxes{value: 3 * COST}(ids, address(contests));
    }

    function testPublicRequestUsesRealOwnership() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 50);
        _claim(bob, id, 50, 49);
        // bob sends a box back with a plain transfer, then buys it again:
        // the counter reads 100 but only 99 boxes are really held
        vm.prank(bob);
        boxes.transferFrom(bob, address(contests), id * 100 + 98);
        _claim(bob, id, 98, 1);
        assertEq(contests.getContestData(id).boxesClaimed, 100);
        assertFalse(contests.gridFilled(id));
        vm.prank(carol);
        vm.expectRevert(Contests.CallerNotContestCreator.selector);
        contests.fetchRandomValues{value: VRF_FEE}(id);
        // the real 100th box fills the grid
        _claim(carol, id, 99, 1);
        assertTrue(contests.gridFilled(id));
        vm.prank(carol);
        contests.fetchRandomValues{value: VRF_FEE}(id);
    }

    // ---------- M-4 ----------

    function testScorePassthroughUsesOwnerConfig() public {
        _create(address(0), COST, address(quarters)); // GAME now has a contest
        contests.setOracleRequestConfig(6, 300000, bytes32("job"));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.fetchGameScores.selector), abi.encode(bytes32(0)));
        vm.expectCall(address(oracle), abi.encodeCall(GameScoreOracle.fetchGameScores, (6, 300000, bytes32("job"), GAME)));
        vm.prank(bob);
        contests.fetchFreshGameScores(999, 1, bytes32("evil"), GAME);
    }

    function testScorePassthroughRejectsGamesWithoutContests() public {
        vm.expectRevert(Contests.UnknownGame.selector);
        contests.fetchFreshGameScores(0, 0, bytes32(0), 123456);
        vm.expectRevert(Contests.UnknownGame.selector);
        contests.fetchFreshScoreChanges(0, 0, bytes32(0), 123456);
    }

    function testTitleAndDescriptionLengthCapped() public {
        bytes memory longTitle = new bytes(101);
        bytes memory longDesc = new bytes(501);
        vm.expectRevert(Contests.TitleTooLong.selector);
        contests.createContest(GAME, COST, address(0), string(longTitle), "d", address(quarters));
        vm.expectRevert(Contests.DescriptionTooLong.selector);
        contests.createContest(GAME, COST, address(0), "t", string(longDesc), address(quarters));
    }

    function testSpareChangeToRejecterIsCredited() public {
        uint256 id = _create(address(0), COST, address(quarters));
        Rejecter r = new Rejecter();
        vm.deal(address(r), 1 ether);
        _claim(bob, id, 1, 1);
        // the rejecter asks for boxes 0 and 1 but box 1 is taken: it pays for one
        vm.prank(address(r));
        contests.claimBoxes{value: 2 * COST}(_ids(id, 0, 2), address(r));
        assertEq(boxes.ownerOf(id * 100), address(r));
        assertEq(contests.owed(address(r), address(0)), COST, "change credited, claim not reverted");
    }

    function testAnyoneCanPushOwedToWinner() public {
        BlockingToken t = new BlockingToken();
        uint256 id = _create(address(t), 1e6, address(quarters));
        t.mint(alice, 1e6);
        vm.startPrank(alice);
        t.approve(address(contests), 1e6);
        contests.claimBoxes(_ids(id, 33, 1), alice);
        vm.stopPrank();
        _lockAndAssign(id);
        _mockScores(3, 3, 100, true);
        t.setBlocked(alice, true);
        contests.processPayouts(id);
        uint256 pot = 1e6 - 1e6 * 20 / 1000;
        t.setBlocked(alice, false);
        vm.prank(carol);
        contests.withdrawOwedFor(alice, address(t));
        assertEq(t.balanceOf(alice), pot);
        assertEq(contests.owed(alice, address(t)), 0);
    }

    function testUnsoldRemainderSweptToTreasury() public {
        uint256 id = _create(address(0), 17, address(quarters));
        vm.prank(alice);
        contests.claimBoxes{value: 17 * 3}(_ids(id, 0, 3), alice);
        _lockAndAssign(id);
        _mockScores(9, 9, 100, true); // box 99 unsold
        vm.prank(carol);
        contests.processPayouts(id);
        uint256 pool = contests.unsoldWinnings(id);
        assertGt(pool % 3, 0, "test needs a remainder");
        vm.prank(carol);
        contests.distributeUnsoldShare(_ids(id, 0, 3));
        uint256 before = treasury.balance;
        contests.sweepUnsoldRemainder(id);
        assertEq(treasury.balance - before, pool % 3);
        assertEq(address(contests).balance, 0);
        vm.expectRevert(Contests.NothingOwed.selector);
        contests.sweepUnsoldRemainder(id);
    }
    function testOnlyOwnerSetsOracleConfig() public {
        vm.prank(bob);
        vm.expectRevert();
        contests.setOracleRequestConfig(1, 1, bytes32(0));
    }

    // ---------- M-6 ----------

    function testFeeOnTransferTokenRejected() public {
        FeeToken t = new FeeToken();
        uint256 id = _create(address(t), 100e18, address(quarters));
        t.mint(alice, 100e18);
        vm.startPrank(alice);
        t.approve(address(contests), 100e18);
        vm.expectRevert(Contests.UnsupportedToken.selector);
        contests.claimBoxes(_ids(id, 0, 1), alice);
        vm.stopPrank();
    }

    function testHugeBoxCostRejected() public {
        vm.expectRevert(Contests.BoxCostNotSet.selector);
        contests.createContest(GAME, type(uint256).max, address(0x1), "t", "d", address(quarters));
    }

    // ---------- L-3 ----------

    function testMetadataWinnerMatchesPayoutConvention() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 100);
        _lockAndAssign(id);
        // home 7, away 3: payouts go to row 7 / col 3 = box 73
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.getGameScores.selector),
            abi.encode(uint8(7), uint8(7), uint8(7), uint8(7), uint8(3), uint8(3), uint8(3), uint8(3), uint8(100), false));
        vm.mockCall(address(oracle), abi.encodeWithSelector(GameScoreOracle.isGameCompleted.selector), abi.encode(true));
        IContestTypes.GameScore memory g = contests.getGameScores(GAME);
        assertEq(contests.getWinningQuarters(id, 7, 3, g).length, 4, "box 73 wins");
        assertEq(contests.getWinningQuarters(id, 3, 7, g).length, 0, "mirror box 37 does not");
        assertEq(contests.getBoxOwner(id, 7, 3), alice);

        assertFalse(contests.hasUnclaimedRewards(id, 1));
        contests.processPayouts(id);
        assertTrue(contests.hasUnclaimedRewards(id, 1), "paid quarter reported so Boxes shows no unclaimed reward");
        string memory uri = boxes.tokenURI(id * 100 + 73);
        assertGt(bytes(uri).length, 0);
    }

    // ---------- L-4 ----------

    function testRequestClosesClaimsBeforeCallingOut() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(alice, id, 0, 1);
        ProbeRandomNumbers probe = new ProbeRandomNumbers(contests);
        contests.setRandomNumbers(address(probe));
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(id);
        assertFalse(probe.sawOpen(), "claims were already closed when RandomNumbers was called");
    }

    // ---------- L-5 ----------

    function testBatchClaimSkipsTakenBoxes() public {
        uint256 id = _create(address(0), COST, address(quarters));
        _claim(bob, id, 1, 1);
        uint256 before = alice.balance;
        vm.prank(alice);
        contests.claimBoxes{value: 3 * COST}(_ids(id, 0, 3), alice);
        assertEq(before - alice.balance, 2 * COST, "charged only for boxes received");
        assertEq(boxes.ownerOf(id * 100), alice);
        assertEq(boxes.ownerOf(id * 100 + 1), bob);
        assertEq(boxes.ownerOf(id * 100 + 2), alice);
        assertEq(contests.getContestData(id).boxesClaimed, 3);
        // a batch where every box is taken still reverts
        vm.prank(carol);
        vm.expectRevert(Contests.BoxAlreadyClaimed.selector);
        contests.claimBoxes{value: COST}(_ids(id, 1, 1), carol);
    }

    // ---------- L-7 / L-8 ----------

    function testZeroValueTransfersSkipped() public {
        BlockingToken t = new BlockingToken();
        uint256 id = _create(address(t), 1, address(quarters));
        t.mint(alice, 1);
        vm.startPrank(alice);
        t.approve(address(contests), 1);
        contests.claimBoxes(_ids(id, 11, 1), alice);
        vm.stopPrank();
        _lockAndAssign(id);
        _mockScores(1, 1, 100, true);
        contests.processPayouts(id); // fee rounds to 0 and q1..q3 round to 0: must not revert
        assertEq(t.balanceOf(alice), 1);
    }

    function testUnsoldBoxWinningsAllGoToSoldBoxes() public {
        uint256 id = _create(address(0), 101, address(quarters));
        vm.prank(alice);
        contests.claimBoxes{value: 101}(_ids(id, 0, 1), alice);
        _lockAndAssign(id);
        _mockScores(9, 9, 100, true); // box 99 is unsold
        uint256 carolBefore = carol.balance;
        vm.prank(carol);
        contests.processPayouts(id);
        assertEq(carol.balance, carolBefore, "caller gets nothing for unsold boxes");
        assertEq(contests.unsoldWinnings(id), 99);
        // anyone can push the share to the box owner
        uint256 aliceBefore = alice.balance;
        vm.prank(carol);
        contests.distributeUnsoldShare(_ids(id, 0, 100));
        assertEq(alice.balance - aliceBefore, 99);
        assertEq(address(contests).balance, 0, "every unit paid out");
        vm.expectRevert(Contests.NothingOwed.selector);
        contests.distributeUnsoldShare(_ids(id, 0, 1));
    }

    // ---------- L-9 ----------

    function testFirstContestIdStartsAfterExistingTokens() public {
        _create(address(0), COST, address(quarters)); // mints tokens 0..99
        Contests next = new Contests(treasury, boxes, oracle, manager, rn, 0);
        assertEq(next.firstContestId(), 1, "lifted past the existing grid");
        assertEq(next.nextTokenId(), 100);
        Contests later = new Contests(treasury, boxes, oracle, manager, rn, 5);
        assertEq(later.firstContestId(), 5, "a higher floor is kept");
    }
    function testBoxScoresForUnknownContestDoNotRevert() public view {
        (uint256 r, uint256 c) = contests.fetchBoxScores(42, 4242);
        assertEq(r + c, 0);
    }

    // ---------- INFO-5 ----------

    function testStrayFulfillmentsIgnored() public {
        uint8[] memory d = new uint8[](10);
        for (uint8 i = 0; i < 10; i++) d[i] = 9 - i;
        // contest that does not exist
        vm.prank(address(rn));
        contests.fulfillRandomNumbers(77, d, d);
        assertFalse(contests.isRandomValuesSet(77));
        // contest that is still open
        uint256 id = _create(address(0), COST, address(quarters));
        vm.prank(address(rn));
        contests.fulfillRandomNumbers(id, d, d);
        assertFalse(contests.isRandomValuesSet(id));
        // malformed arrays
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(id);
        vm.prank(address(rn));
        contests.fulfillRandomNumbers(id, new uint8[](3), d);
        assertFalse(contests.isRandomValuesSet(id));
    }
}
