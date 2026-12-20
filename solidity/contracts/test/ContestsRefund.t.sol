// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import "../src/Contests.sol";
import "../src/Boxes.sol";
import "../src/GameScoreOracle.sol";
import "../src/ContestsManager.sol";
import "../src/QuartersOnlyPayoutStrategy.sol";
import "./DummyVRF.sol";
import "./DummyRandomNumbers.sol";
import "./MockERC20.sol";

/// Re-enters releaseBoxes from its ETH receive hook.
contract ReentrantReleaser {
    Contests public contests;
    uint256[] public ids;
    bool public reentered;
    bool public reentrySucceeded;

    constructor(Contests contests_) { contests = contests_; }

    function claim(uint256[] memory tokenIds, uint256 cost) external {
        ids = tokenIds;
        contests.claimBoxes{value: cost}(tokenIds, address(this));
    }

    function release() external {
        contests.releaseBoxes(ids);
    }

    receive() external payable {
        if (!reentered) {
            reentered = true;
            try contests.releaseBoxes(ids) { reentrySucceeded = true; } catch {}
        }
    }
}

/// Rejects every ETH transfer.
contract EthRejecter {
    Contests public contests;
    constructor(Contests contests_) { contests = contests_; }
    function claim(uint256[] memory tokenIds, uint256 cost) external {
        contests.claimBoxes{value: cost}(tokenIds, address(this));
    }
    function release(uint256[] memory tokenIds) external {
        contests.releaseBoxes(tokenIds);
    }
}

contract ContestsRefundTest is Test {
    Contests public contests;
    Boxes public boxes;
    GameScoreOracle public gameScoreOracle;
    ContestsManager public contestsManager;
    DummyRandomNumbers public randomNumbers;
    QuartersOnlyPayoutStrategy public strategy;
    MockERC20 public usdc;

    address public treasury = address(0xFEE);
    address public creator = address(0xC0);
    address public alice = address(0xA11CE);
    address public bob = address(0xB0B);
    address public carol = address(0xCA201);

    uint256 constant BOX_COST = 0.01 ether;
    uint256 constant USDC_COST = 5e6;
    uint256 constant VRF_FEE = 0.001 ether;
    uint256 constant GAME_ID = 401772510;
    uint256 constant FIRST_ID = 84;

    function setUp() public {
        DummyVRF dummyVRF = new DummyVRF();
        boxes = new Boxes();
        contestsManager = new ContestsManager();
        gameScoreOracle = new GameScoreOracle(address(dummyVRF));
        randomNumbers = new DummyRandomNumbers(address(dummyVRF));
        strategy = new QuartersOnlyPayoutStrategy();
        contests = new Contests(treasury, boxes, gameScoreOracle, contestsManager, randomNumbers, FIRST_ID);
        boxes.setContests(contests);
        randomNumbers.setContests(address(contests));
        contestsManager.setContestStorage(address(contests));
        contests.setApprovedStrategy(address(strategy), true);
        usdc = new MockERC20("USD Coin", "USDC", 6);

        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
        vm.deal(carol, 100 ether);
        vm.deal(creator, 100 ether);
    }

    // ---------- helpers ----------

    function _createEthContest() internal returns (uint256 contestId) {
        contestId = contests.contestIdCounter();
        vm.prank(creator);
        contests.createContest(GAME_ID, BOX_COST, address(0), "t", "d", address(strategy));
    }

    function _createUsdcContest() internal returns (uint256 contestId) {
        contestId = contests.contestIdCounter();
        vm.prank(creator);
        contests.createContest(GAME_ID, USDC_COST, address(usdc), "t", "d", address(strategy));
    }

    function _ids(uint256 contestId, uint256 from, uint256 count) internal pure returns (uint256[] memory ids) {
        ids = new uint256[](count);
        for (uint256 i = 0; i < count; i++) ids[i] = contestId * 100 + from + i;
    }

    function _claimEth(address who, uint256[] memory ids) internal {
        vm.prank(who);
        contests.claimBoxes{value: BOX_COST * ids.length}(ids, who);
    }

    function _fillEth(uint256 contestId) internal {
        _claimEth(alice, _ids(contestId, 0, 50));
        _claimEth(bob, _ids(contestId, 50, 50));
    }

    function _assignNumbers(uint256 contestId) internal {
        uint8[] memory digits = new uint8[](10);
        for (uint8 i = 0; i < 10; i++) digits[i] = i;
        vm.prank(address(randomNumbers));
        contests.fulfillRandomNumbers(contestId, digits, digits);
    }

    function _mockFinishedGame(uint8 homeDigit, uint8 awayDigit) internal {
        vm.mockCall(
            address(gameScoreOracle),
            abi.encodeWithSelector(GameScoreOracle.getGameScores.selector),
            abi.encode(homeDigit, homeDigit, homeDigit, homeDigit, awayDigit, awayDigit, awayDigit, awayDigit, uint8(100), false)
        );
        vm.mockCall(
            address(gameScoreOracle),
            abi.encodeWithSelector(GameScoreOracle.isGameCompleted.selector),
            abi.encode(true)
        );
    }

    // ---------- ids ----------

    function testIdsStartAtFirstContestId() public {
        assertEq(contests.firstContestId(), FIRST_ID);
        uint256 contestId = _createEthContest();
        assertEq(contestId, FIRST_ID);
        assertEq(contests.nextTokenId(), (FIRST_ID + 1) * 100);
        assertEq(boxes.ownerOf(FIRST_ID * 100), address(contests));
        assertEq(boxes.ownerOf(FIRST_ID * 100 + 99), address(contests));
        assertEq(contests.getContestData(contestId).id, FIRST_ID);
        // metadata resolves for the offset token range
        assertGt(bytes(boxes.tokenURI(FIRST_ID * 100 + 42)).length, 0);
    }

    // ---------- release: ETH ----------

    function testReleaseRefundsEthAndReturnsBox() public {
        uint256 contestId = _createEthContest();
        uint256[] memory ids = _ids(contestId, 0, 3);
        _claimEth(alice, ids);

        uint256[] memory give = new uint256[](2);
        give[0] = ids[0];
        give[1] = ids[2];

        uint256 balBefore = alice.balance;
        vm.expectEmit(true, true, true, true);
        emit Contests.BoxReleased(contestId, ids[0], alice, BOX_COST);
        vm.expectEmit(true, true, true, true);
        emit Contests.BoxReleased(contestId, ids[2], alice, BOX_COST);
        vm.prank(alice);
        contests.releaseBoxes(give);

        assertEq(alice.balance, balBefore + 2 * BOX_COST, "refund");
        assertEq(boxes.ownerOf(ids[0]), address(contests));
        assertEq(boxes.ownerOf(ids[1]), alice);
        assertEq(boxes.ownerOf(ids[2]), address(contests));
        IContestTypes.ContestView memory c = contests.getContestData(contestId);
        assertEq(c.boxesClaimed, 1);
        assertEq(c.totalRewards, BOX_COST);
        assertEq(address(contests).balance, BOX_COST);
    }

    function testReleasedBoxCanBeClaimedAgain() public {
        uint256 contestId = _createEthContest();
        uint256[] memory ids = _ids(contestId, 7, 1);
        _claimEth(alice, ids);
        vm.prank(alice);
        contests.releaseBoxes(ids);
        _claimEth(bob, ids);
        assertEq(boxes.ownerOf(ids[0]), bob);
        assertEq(contests.getContestData(contestId).boxesClaimed, 1);
        assertEq(contests.getContestData(contestId).totalRewards, BOX_COST);
    }

    function testReleaseAllowedWhenGridFullButNumbersNotRequested() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        uint256[] memory ids = _ids(contestId, 0, 1);
        vm.prank(alice);
        contests.releaseBoxes(ids);
        assertEq(contests.getContestData(contestId).boxesClaimed, 99);
    }

    // ---------- release: ERC20 ----------

    function testReleaseRefundsErc20() public {
        uint256 contestId = _createUsdcContest();
        uint256[] memory ids = _ids(contestId, 10, 4);
        usdc.mint(alice, 4 * USDC_COST);
        vm.startPrank(alice);
        usdc.approve(address(contests), 4 * USDC_COST);
        contests.claimBoxes(ids, alice);
        assertEq(usdc.balanceOf(alice), 0);
        contests.releaseBoxes(ids);
        vm.stopPrank();
        assertEq(usdc.balanceOf(alice), 4 * USDC_COST);
        assertEq(usdc.balanceOf(address(contests)), 0);
        assertEq(contests.getContestData(contestId).boxesClaimed, 0);
        assertEq(contests.getContestData(contestId).totalRewards, 0);
    }

    // ---------- release: who and when ----------

    function testOnlyOwnerCanRelease() public {
        uint256 contestId = _createEthContest();
        uint256[] memory ids = _ids(contestId, 0, 1);
        _claimEth(alice, ids);
        vm.prank(bob);
        vm.expectRevert(Contests.NotBoxOwner.selector);
        contests.releaseBoxes(ids);
    }

    function testCannotReleaseUnclaimedBox() public {
        uint256 contestId = _createEthContest();
        uint256[] memory ids = _ids(contestId, 0, 1);
        vm.prank(alice);
        vm.expectRevert(Contests.NotBoxOwner.selector);
        contests.releaseBoxes(ids);
    }

    function testTransferredBoxRefundsCurrentOwner() public {
        uint256 contestId = _createEthContest();
        uint256[] memory ids = _ids(contestId, 0, 1);
        _claimEth(alice, ids);
        vm.prank(alice);
        boxes.transferFrom(alice, carol, ids[0]);

        vm.prank(alice);
        vm.expectRevert(Contests.NotBoxOwner.selector);
        contests.releaseBoxes(ids);

        uint256 before = carol.balance;
        vm.prank(carol);
        contests.releaseBoxes(ids);
        assertEq(carol.balance, before + BOX_COST);
    }

    function testCannotReleaseAfterNumbersRequested() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        vm.prank(carol);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        vm.prank(alice);
        vm.expectRevert(Contests.BoxesCannotBeReleased.selector);
        contests.releaseBoxes(_ids(contestId, 0, 1));
    }

    function testCannotReleaseAfterNumbersAssigned() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        vm.prank(carol);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        _assignNumbers(contestId);
        vm.prank(alice);
        vm.expectRevert(Contests.BoxesCannotBeReleased.selector);
        contests.releaseBoxes(_ids(contestId, 0, 1));
    }

    function testCannotReleaseAfterCreatorLocksEarly() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 2));
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        vm.prank(alice);
        vm.expectRevert(Contests.BoxesCannotBeReleased.selector);
        contests.releaseBoxes(_ids(contestId, 0, 1));
    }

    function testCannotReleaseInNonexistentContest() public {
        uint256[] memory ids = _ids(FIRST_ID + 5, 0, 1);
        vm.prank(alice);
        vm.expectRevert(Contests.BoxesCannotBeReleased.selector);
        contests.releaseBoxes(ids);
    }

    function testReleaseRejectsMixedContests() public {
        uint256 a = _createEthContest();
        uint256 b = _createEthContest();
        _claimEth(alice, _ids(a, 0, 1));
        _claimEth(alice, _ids(b, 0, 1));
        uint256[] memory ids = new uint256[](2);
        ids[0] = a * 100;
        ids[1] = b * 100;
        vm.prank(alice);
        vm.expectRevert(Contests.BoxNotInContest.selector);
        contests.releaseBoxes(ids);
    }

    function testReleaseRejectsDuplicates() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 1));
        uint256[] memory ids = new uint256[](2);
        ids[0] = contestId * 100;
        ids[1] = contestId * 100;
        vm.prank(alice);
        vm.expectRevert(Contests.NotBoxOwner.selector);
        contests.releaseBoxes(ids);
    }

    function testReleaseRejectsEmpty() public {
        vm.prank(alice);
        vm.expectRevert(Contests.NoBoxesProvided.selector);
        contests.releaseBoxes(new uint256[](0));
    }

    function testReleaseIsNotReentrant() public {
        uint256 contestId = _createEthContest();
        ReentrantReleaser attacker = new ReentrantReleaser(contests);
        vm.deal(address(attacker), 1 ether);
        attacker.claim(_ids(contestId, 0, 2), 2 * BOX_COST);
        uint256 contractBalBefore = address(contests).balance;
        attacker.release();
        assertTrue(attacker.reentered());
        assertFalse(attacker.reentrySucceeded());
        assertEq(address(contests).balance, contractBalBefore - 2 * BOX_COST);
    }

    function testReleaseToEthRejecterIsCreditedNotReverted() public {
        uint256 contestId = _createEthContest();
        EthRejecter rejecter = new EthRejecter(contests);
        vm.deal(address(rejecter), 1 ether);
        uint256[] memory ids = _ids(contestId, 0, 1);
        rejecter.claim(ids, BOX_COST);
        rejecter.release(ids);
        assertEq(boxes.ownerOf(ids[0]), address(contests));
        assertEq(contests.getContestData(contestId).boxesClaimed, 0);
        assertEq(contests.owed(address(rejecter), address(0)), BOX_COST, "refund credited");
        // anyone can push it once the holder can receive; here it still cannot
        vm.expectRevert(Contests.FailedToSendETH.selector);
        contests.withdrawOwedFor(address(rejecter), address(0));
    }
    function testAnyoneCanAssignNumbersWhenGridFull() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        vm.prank(carol);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        assertFalse(contests.getContestData(contestId).boxesCanBeClaimed);
    }

    function testReleaseUndoesTheFill() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        assertTrue(contests.gridFilled(contestId));
        vm.prank(alice);
        contests.releaseBoxes(_ids(contestId, 0, 1));
        assertFalse(contests.gridFilled(contestId));
        vm.prank(carol);
        vm.expectRevert(Contests.CallerNotContestCreator.selector);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        // refilling requests again automatically when funded
        contests.fundRandomness{value: 0.01 ether}();
        _claimEth(bob, _ids(contestId, 0, 1));
        assertFalse(contests.getContestData(contestId).boxesCanBeClaimed, "refill requested numbers");
    }

    function testFillAndReleaseInOneGoGivesNoLockRight() public {
        // audit 1319 M-1: fill a part-sold grid with no funding, release, then lock
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 20));
        _claimEth(bob, _ids(contestId, 20, 80));
        vm.prank(bob);
        contests.releaseBoxes(_ids(contestId, 20, 80));
        vm.prank(bob);
        vm.expectRevert(Contests.CallerNotContestCreator.selector);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        assertTrue(contests.getContestData(contestId).boxesCanBeClaimed);
    }
    function testCreatorOnlyBeforeTheGridHasFilled() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 99));
        vm.prank(carol);
        vm.expectRevert(Contests.CallerNotContestCreator.selector);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
    }

    function testCreatorCanStillAssignEarly() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 1));
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        vm.prank(bob);
        vm.expectRevert(Contests.BoxesCannotBeClaimed.selector);
        contests.claimBoxes{value: BOX_COST}(_ids(contestId, 1, 1), bob);
    }

    function testSecondFulfillmentDoesNotOverwriteNumbers() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        _assignNumbers(contestId);
        uint8[] memory other = new uint8[](10);
        for (uint8 i = 0; i < 10; i++) other[i] = 9 - i;
        vm.prank(address(randomNumbers));
        contests.fulfillRandomNumbers(contestId, other, other);
        assertEq(contests.fetchContestRows(contestId)[0], 0);
        assertEq(contests.fetchContestCols(contestId)[9], 9);
    }

    // ---------- claim hardening ----------

    function testErc20ClaimPullsFromCallerNotPlayer() public {
        uint256 contestId = _createUsdcContest();
        usdc.mint(alice, 10 * USDC_COST);
        vm.prank(alice);
        usdc.approve(address(contests), type(uint256).max);
        // bob cannot spend alice's allowance by naming her as player
        vm.prank(bob);
        vm.expectRevert();
        contests.claimBoxes(_ids(contestId, 0, 1), alice);
        assertEq(usdc.balanceOf(alice), 10 * USDC_COST);

        // bob can gift a box to alice with his own tokens
        usdc.mint(bob, USDC_COST);
        vm.startPrank(bob);
        usdc.approve(address(contests), USDC_COST);
        contests.claimBoxes(_ids(contestId, 0, 1), alice);
        vm.stopPrank();
        assertEq(boxes.ownerOf(contestId * 100), alice);
        assertEq(usdc.balanceOf(bob), 0);
    }

    function testErc20ClaimReturnsUnusedEth() public {
        uint256 contestId = _createUsdcContest();
        usdc.mint(alice, USDC_COST);
        vm.startPrank(alice);
        usdc.approve(address(contests), USDC_COST);
        uint256 before = alice.balance;
        contests.claimBoxes{value: 1 ether}(_ids(contestId, 0, 1), alice);
        vm.stopPrank();
        assertEq(alice.balance, before, "ETH sent with a token claim is returned");
        assertEq(address(contests).balance, 0);
    }

    function testEthOverpaymentReturnsToPayer() public {
        uint256 contestId = _createEthContest();
        uint256 bobBefore = bob.balance;
        uint256 aliceBefore = alice.balance;
        vm.prank(bob);
        contests.claimBoxes{value: BOX_COST * 3}(_ids(contestId, 0, 1), alice);
        assertEq(bob.balance, bobBefore - BOX_COST);
        assertEq(alice.balance, aliceBefore);
        assertEq(boxes.ownerOf(contestId * 100), alice);
    }

    function testClaimRejectsEmptyAndZeroPlayer() public {
        uint256 contestId = _createEthContest();
        vm.prank(alice);
        vm.expectRevert(Contests.NoBoxesProvided.selector);
        contests.claimBoxes(new uint256[](0), alice);
        vm.prank(alice);
        vm.expectRevert(Contests.ZeroAddress.selector);
        contests.claimBoxes{value: BOX_COST}(_ids(contestId, 0, 1), address(0));
    }

    // ---------- payouts ----------

    function testPayoutsUnchangedAndTreasuryFeePaidOnce() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        // a second, unrelated contest keeps funds in the contract
        uint256 other = _createEthContest();
        _claimEth(carol, _ids(other, 0, 10));

        vm.prank(carol);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        _assignNumbers(contestId);
        // home digit 3 (row 3), away digit 7 (col 7) -> box 37, owned by alice
        _mockFinishedGame(3, 7);

        uint256 pot = 100 * BOX_COST;
        uint256 fee = pot * 20 / 1000;
        uint256 aliceBefore = alice.balance;
        uint256 treasuryBefore = treasury.balance;

        contests.processPayouts(contestId);
        assertEq(alice.balance - aliceBefore, pot - fee, "winner gets pot after fee");
        assertEq(treasury.balance - treasuryBefore, fee, "fee once");
        assertTrue(contests.treasuryFeePaid(contestId));

        // calling again must not pay anything twice
        contests.processPayouts(contestId);
        contests.processPayouts(contestId);
        assertEq(treasury.balance - treasuryBefore, fee, "fee still once");
        assertEq(alice.balance - aliceBefore, pot - fee);
        // the other contest's money is untouched
        assertEq(address(contests).balance, 10 * BOX_COST);
    }

    function testRefundedBoxWinIsSharedBySoldBoxes() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        // alice gives up box 37, then the creator locks the grid with 99 boxes
        vm.prank(alice);
        contests.releaseBoxes(_ids(contestId, 37, 1));
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        assertEq(contests.soldBoxesAtLock(contestId), 99);
        _assignNumbers(contestId);
        _mockFinishedGame(3, 7);

        uint256 pot = 99 * BOX_COST;
        uint256 afterFee = pot - pot * 20 / 1000;
        uint256 treasuryBefore = treasury.balance;
        uint256 carolBefore = carol.balance;
        vm.prank(carol);
        contests.processPayouts(contestId);
        assertEq(carol.balance, carolBefore, "caller gets nothing");
        assertEq(treasury.balance - treasuryBefore, pot * 20 / 1000, "treasury gets only the fee");
        assertEq(contests.unsoldWinnings(contestId), afterFee);

        uint256 aliceBefore = alice.balance;
        uint256 bobBefore = bob.balance;
        vm.prank(carol);
        contests.distributeUnsoldShare(_ids(contestId, 0, 100));
        uint256 perBox = afterFee / 99;
        assertEq(alice.balance - aliceBefore, perBox * 49, "alice holds 49 boxes");
        assertEq(bob.balance - bobBefore, perBox * 50, "bob holds 50 boxes");
    }

    function testLastUsdcBuyerFundsRequestWithoutSubsidy() public {
        uint256 id = _createUsdcContest();
        usdc.mint(alice, 99 * USDC_COST);
        usdc.mint(bob, USDC_COST);
        vm.startPrank(alice);
        usdc.approve(address(contests), 99 * USDC_COST);
        contests.claimBoxes(_ids(id, 0, 99), alice);
        vm.stopPrank();
        assertEq(contests.randomValuesRequestedAt(id), 0);
        uint256 before = bob.balance;
        vm.startPrank(bob);
        usdc.approve(address(contests), USDC_COST);
        contests.claimBoxes{value: VRF_FEE * 2}(_ids(id, 99, 1), bob);
        vm.stopPrank();
        assertEq(before - bob.balance, VRF_FEE);
        assertEq(contests.randomValuesRequestedAt(id), block.timestamp);
        assertEq(contests.soldBoxesAtLock(id), 100);
        assertEq(contests.getContestData(id).totalRewards, 100 * USDC_COST);
        assertFalse(contests.getContestData(id).boxesCanBeClaimed);
    }

    function testFillingClaimRequestsNumbersWithSpareEth() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 99));
        uint256 before = bob.balance;
        vm.prank(bob);
        contests.claimBoxes{value: BOX_COST + 1 ether}(_ids(contestId, 99, 1), bob);
        assertFalse(contests.getContestData(contestId).boxesCanBeClaimed, "numbers requested");
        assertEq(before - bob.balance, BOX_COST + VRF_FEE, "paid box + VRF fee, rest returned");
    }

    function testFillingPurchaseSurvivesVrfQuoteFailure() public {
        uint256 id = _createEthContest();
        _claimEth(alice, _ids(id, 0, 99));
        vm.mockCallRevert(address(randomNumbers), abi.encodeWithSelector(RandomNumbers.getCurrentRequestPrice.selector), "down");
        _claimEth(bob, _ids(id, 99, 1));
        assertEq(boxes.ownerOf(id * 100 + 99), bob);
        assertTrue(contests.gridFilled(id));
        assertEq(contests.randomValuesRequestedAt(id), 0);
    }

    function testFillingPurchaseSurvivesVrfRequestFailure() public {
        contests.fundRandomness{value: 0.01 ether}();
        uint256 id = _createEthContest();
        _claimEth(alice, _ids(id, 0, 99));
        vm.mockCallRevert(address(randomNumbers), abi.encodeWithSelector(RandomNumbers.requestRandomNumbers.selector), "down");
        _claimEth(bob, _ids(id, 99, 1));
        assertEq(boxes.ownerOf(id * 100 + 99), bob);
        assertTrue(contests.getContestData(id).boxesCanBeClaimed);
        assertEq(contests.randomnessFund(), 0.01 ether);
        assertEq(contests.randomValuesRequestedAt(id), 0);
    }

    function testFillingClaimUsesRandomnessFund() public {
        contests.fundRandomness{value: 0.01 ether}();
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 99));
        _claimEth(bob, _ids(contestId, 99, 1)); // exact payment, no spare
        assertFalse(contests.getContestData(contestId).boxesCanBeClaimed, "numbers requested");
        assertEq(contests.randomnessFund(), 0.01 ether - VRF_FEE);
    }

    function testFillingClaimWithoutFundingJustLatches() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        assertTrue(contests.gridFilled(contestId));
        assertTrue(contests.getContestData(contestId).boxesCanBeClaimed, "no request without funding");
    }

    function testOnlyOwnerWithdrawsFundAndOnlyTheFund() public {
        contests.fundRandomness{value: 0.01 ether}();
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 10));
        vm.prank(alice);
        vm.expectRevert();
        contests.withdrawRandomnessFund(0.01 ether, alice);
        vm.expectRevert();
        contests.withdrawRandomnessFund(0.02 ether, carol);
        contests.withdrawRandomnessFund(0.01 ether, carol);
        assertEq(address(contests).balance, 10 * BOX_COST);
    }

    function testReopenAfterRandomnessTimeout() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 5));
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        vm.expectRevert(Contests.ContestCannotBeReopened.selector);
        contests.reopenContest(contestId);
        vm.warp(block.timestamp + 1 hours);
        vm.prank(carol);
        contests.reopenContest(contestId);
        // refunds work again
        uint256 before = alice.balance;
        vm.prank(alice);
        contests.releaseBoxes(_ids(contestId, 0, 5));
        assertEq(alice.balance - before, 5 * BOX_COST);
        // a late answer to the old request is ignored
        _assignNumbers(contestId);
        assertFalse(contests.isRandomValuesSet(contestId));
    }

    function testRetryRandomnessAfterReopenAndGrace() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        uint256 t0 = block.timestamp;
        vm.prank(carol);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        // a pending request cannot be replaced
        vm.prank(bob);
        vm.expectRevert(Contests.BoxesCannotBeClaimed.selector);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        vm.warp(t0 + 1 hours);
        contests.reopenContest(contestId);
        // holders get a refund window before anyone can lock again
        vm.prank(bob);
        vm.expectRevert(Contests.ReopenGraceActive.selector);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        vm.warp(t0 + 2 hours);
        vm.prank(bob);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        _assignNumbers(contestId);
        assertTrue(contests.isRandomValuesSet(contestId));
        vm.prank(bob);
        vm.expectRevert(Contests.RandomValuesAlreadyFetched.selector);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
    }
    function testReleaseWorksDuringReopenGrace() public {
        uint256 contestId = _createEthContest();
        _fillEth(contestId);
        vm.prank(carol);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        vm.warp(block.timestamp + 1 hours);
        contests.reopenContest(contestId);
        // even the creator cannot relock immediately
        vm.prank(creator);
        vm.expectRevert(Contests.ReopenGraceActive.selector);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        uint256 before = alice.balance;
        vm.prank(alice);
        contests.releaseBoxes(_ids(contestId, 0, 1));
        assertEq(alice.balance - before, BOX_COST);
    }
    function testRefundModeThirtyDaysAfterKickoffWithoutReports() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 3));
        _claimEth(bob, _ids(contestId, 3, 2));
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        _assignNumbers(contestId);
        uint256[] memory games = new uint256[](1);
        uint64[] memory times = new uint64[](1);
        games[0] = GAME_ID;
        times[0] = uint64(block.timestamp + 120 days);
        contests.setGameKickoffs(games, times);
        vm.warp(times[0] + 30 days - 1);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.refundUnreportedContest(_ids(contestId, 0, 5));
        vm.warp(times[0] + 30 days);
        uint256 aliceBefore = alice.balance;
        uint256 bobBefore = bob.balance;
        // anyone can push the refunds for every box in one call
        vm.prank(carol);
        contests.refundUnreportedContest(_ids(contestId, 0, 100));
        assertEq(alice.balance - aliceBefore, 3 * BOX_COST);
        assertEq(bob.balance - bobBefore, 2 * BOX_COST);
        assertTrue(contests.refundMode(contestId));
        assertEq(contests.getContestData(contestId).totalRewards, 0);
        assertEq(address(contests).balance, 0);
        // payouts are closed for good once refunds started
        _mockFinishedGame(1, 1);
        vm.expectRevert(Contests.RewardsNotClaimable.selector);
        contests.processPayouts(contestId);
    }

    function testNoRefundModeOnceAnyPayoutWasMade() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 100));
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        _assignNumbers(contestId);
        uint256[] memory games = new uint256[](1);
        uint64[] memory times = new uint64[](1);
        games[0] = GAME_ID;
        times[0] = uint64(block.timestamp + 1 days);
        contests.setGameKickoffs(games, times);
        // Q1 only (live payout), then the game never finishes
        vm.mockCall(address(gameScoreOracle), abi.encodeWithSelector(GameScoreOracle.getGameScores.selector),
            abi.encode(uint8(1), uint8(0), uint8(0), uint8(0), uint8(1), uint8(0), uint8(0), uint8(0), uint8(1), false));
        vm.mockCall(address(gameScoreOracle), abi.encodeWithSelector(GameScoreOracle.isGameCompleted.selector), abi.encode(false));
        contests.processPayouts(contestId);
        vm.warp(block.timestamp + 91 days);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.refundUnreportedContest(_ids(contestId, 0, 1));
    }
    function testNoUnreportedRefundOnceGameCompletes() public {
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, 3));
        vm.prank(creator);
        contests.fetchRandomValues{value: VRF_FEE}(contestId);
        _assignNumbers(contestId);
        vm.warp(block.timestamp + 31 days);
        vm.mockCall(address(gameScoreOracle), abi.encodeWithSelector(GameScoreOracle.isGameCompleted.selector), abi.encode(true));
        vm.prank(alice);
        vm.expectRevert(Contests.RefundNotAvailable.selector);
        contests.refundUnreportedContest(_ids(contestId, 0, 3));
    }

    // ---------- fuzz ----------

    function testFuzzClaimReleaseKeepsAccountingSolvent(uint8 claimCount, uint8 releaseCount) public {
        uint256 n = bound(claimCount, 1, 100);
        uint256 r = bound(releaseCount, 0, n);
        uint256 contestId = _createEthContest();
        _claimEth(alice, _ids(contestId, 0, n));
        if (r > 0) {
            vm.prank(alice);
            contests.releaseBoxes(_ids(contestId, 0, r));
        }
        IContestTypes.ContestView memory c = contests.getContestData(contestId);
        assertEq(c.boxesClaimed, n - r);
        assertEq(c.totalRewards, (n - r) * BOX_COST);
        assertEq(address(contests).balance, c.totalRewards);
        assertEq(boxes.balanceOf(alice), n - r);
    }
}
