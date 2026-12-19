// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "forge-std/Test.sol";
import {UpgradeContests} from "../../script/UpgradeContests.s.sol";
import {Contests} from "../src/Contests.sol";
import {Boxes} from "../src/Boxes.sol";
import {ContestsManager} from "../src/ContestsManager.sol";
import {RandomNumbers} from "../src/RandomNumbers.sol";

interface IOwnable2Step {
    function transferOwnership(address) external;
    function acceptOwnership() external;
}

/// Runs script/UpgradeContests.s.sol against live Base state.
/// Skipped unless BASE_RPC_URL and CURRENT_CONTESTS are set, e.g.
///   BASE_RPC_URL=https://mainnet.base.org CURRENT_CONTESTS=0x55d8F49307192e501d9813fC4d116a79f66cffae \
///   forge test --match-contract UpgradeContestsForkTest
contract UpgradeContestsForkTest is Test {
    function testUpgradeOnFork() public {
        string memory rpc = vm.envOr("BASE_RPC_URL", string(""));
        address currentAddr = vm.envOr("CURRENT_CONTESTS", address(0));
        if (bytes(rpc).length == 0 || currentAddr == address(0)) {
            vm.skip(true);
            return;
        }
        vm.createSelectFork(rpc);
        // public RPCs are load balanced; stay a few blocks behind the tip
        vm.rollFork(block.number - 20);
        Contests current = Contests(currentAddr);
        Boxes boxes = current.boxes();
        RandomNumbers rn = current.randomNumbers();
        ContestsManager manager = current.contestsManager();
        uint256 legacyCount = current.contestIdCounter();
        address strategy = current.getContestData(legacyCount - 1).payoutStrategy;

        // hand ownership to a test key so the script can broadcast as owner
        (address owner, uint256 key) = makeAddrAndKey("owner");
        vm.deal(owner, 1 ether);
        vm.startPrank(boxes.owner());
        boxes.transferOwnership(owner);
        manager.transferOwnership(owner);
        IOwnable2Step(address(rn)).transferOwnership(owner);
        vm.stopPrank();
        vm.prank(owner);
        IOwnable2Step(address(rn)).acceptOwnership();

        vm.setEnv("PRIVATE_KEY", vm.toString(key));
        Contests next = new UpgradeContests().run();

        assertEq(address(boxes.contests()), address(next));
        assertEq(address(rn.contests()), address(next));
        assertEq(address(manager.contestStorage()), address(next));
        assertEq(next.firstContestId(), legacyCount);
        assertEq(next.treasury(), current.treasury());
        assertEq(address(next.gameScoreOracle()), address(current.gameScoreOracle()));

        // create, claim, release on the repointed live contracts
        vm.prank(owner);
        next.createContest(1, 1e14, address(0), "fork", "d", strategy);
        uint256 id = legacyCount;
        uint256[] memory ids = new uint256[](1);
        ids[0] = id * 100 + 5;
        address player = makeAddr("player");
        vm.deal(player, 1 ether);
        vm.prank(player);
        next.claimBoxes{value: 1e14}(ids, player);
        assertEq(boxes.ownerOf(ids[0]), player);
        uint256 before = player.balance;
        vm.prank(player);
        next.releaseBoxes(ids);
        assertEq(player.balance, before + 1e14);
        assertEq(boxes.ownerOf(ids[0]), address(next));

        // the old contract can no longer mint into Boxes
        vm.expectRevert();
        current.createContest(1, 1, address(0), "x", "d", strategy);
    }
}
