// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Script, console} from "forge-std/Script.sol";
import {Boxes} from "../contracts/src/Boxes.sol";
import {Contests} from "../contracts/src/Contests.sol";
import {ContestsManager} from "../contracts/src/ContestsManager.sol";
import {RandomNumbers} from "../contracts/src/RandomNumbers.sol";
import {QuartersOnlyPayoutStrategy} from "../contracts/src/QuartersOnlyPayoutStrategy.sol";
import {ScoreChangesPayoutStrategy} from "../contracts/src/ScoreChangesPayoutStrategy.sol";

/**
 * Replaces the live Contests contract and keeps the existing Boxes NFT and
 * ContestsManager, which are pointed at the new Contests.
 *
 * Deploys: Contests, RandomNumbers (fixed shuffle), QuartersOnlyPayoutStrategy
 * and ScoreChangesPayoutStrategy (audit fixes). Reuses: Boxes, ContestsManager,
 * score oracle, treasury and the VRF wrapper, all read from the current
 * Contests, so no addresses are hardcoded. New contest ids continue after the
 * last legacy id because the existing Boxes NFT already holds those token ids.
 *
 * The broadcaster must own Boxes and ContestsManager, and becomes the owner of
 * every new contract.
 *
 * Env:
 *   PRIVATE_KEY       owner key
 *   CURRENT_CONTESTS  the Contests contract the app uses today
 *
 * Usage:
 *   forge script script/UpgradeContests.s.sol --rpc-url <base rpc> --broadcast --verify
 */
contract UpgradeContests is Script {
    struct Deployment {
        Contests contests;
        RandomNumbers randomNumbers;
        QuartersOnlyPayoutStrategy quartersOnly;
        ScoreChangesPayoutStrategy scoreChanges;
    }

    function run() external returns (Deployment memory d) {
        uint256 key = vm.envUint("PRIVATE_KEY");
        address owner = vm.addr(key);
        Contests current = Contests(vm.envAddress("CURRENT_CONTESTS"));

        Boxes boxes = current.boxes();
        ContestsManager manager = current.contestsManager();
        address vrfWrapper = current.randomNumbers().getVRFWrapperAddress();
        uint256 firstContestId = current.contestIdCounter();

        require(boxes.owner() == owner, "broadcaster does not own Boxes");
        require(manager.owner() == owner, "broadcaster does not own ContestsManager");
        require(boxes.contests() == current, "Boxes is not wired to CURRENT_CONTESTS");

        console.log("Boxes:          ", address(boxes));
        console.log("ContestsManager:", address(manager));
        console.log("Oracle:         ", address(current.gameScoreOracle()));
        console.log("Treasury:       ", current.treasury());
        console.log("VRF wrapper:    ", vrfWrapper);
        console.log("First contest id:", firstContestId);

        vm.startBroadcast(key);
        d.randomNumbers = new RandomNumbers(vrfWrapper);
        d.quartersOnly = new QuartersOnlyPayoutStrategy();
        d.scoreChanges = new ScoreChangesPayoutStrategy();
        d.contests = new Contests(
            current.treasury(), boxes, current.gameScoreOracle(), manager, d.randomNumbers, firstContestId
        );
        d.contests.setApprovedStrategy(address(d.quartersOnly), true);
        d.contests.setApprovedStrategy(address(d.scoreChanges), true);
        d.randomNumbers.setContests(address(d.contests));
        boxes.setContests(d.contests);
        manager.setContestStorage(address(d.contests));
        vm.stopBroadcast();

        require(boxes.contests() == d.contests, "Boxes not repointed");
        require(manager.contestStorage() == d.contests, "ContestsManager not repointed");
        require(address(d.randomNumbers.contests()) == address(d.contests), "RandomNumbers not wired");
        // createContest advances past legacy grids minted during this broadcast.
        require(boxes.totalSupply() % 100 == 0, "incomplete legacy grid");

        console.log("New Contests:      ", address(d.contests));
        console.log("New RandomNumbers: ", address(d.randomNumbers));
        console.log("QuartersOnly:      ", address(d.quartersOnly));
        console.log("ScoreChanges:      ", address(d.scoreChanges));
    }
}
