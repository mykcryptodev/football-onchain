// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Script, console} from "forge-std/Script.sol";
import {Boxes} from "../contracts/src/Boxes.sol";
import {Contests} from "../contracts/src/Contests.sol";
import {ContestsManager} from "../contracts/src/ContestsManager.sol";
import {RandomNumbers} from "../contracts/src/RandomNumbers.sol";

/**
 * Replaces the live Contests contract with a new one and points the existing
 * Boxes, RandomNumbers and ContestsManager at it. Nothing else is redeployed.
 *
 * Everything the new Contests needs (treasury, Boxes, oracle, manager,
 * RandomNumbers) is read from the current Contests contract, so no addresses
 * are hardcoded. New contest ids continue after the last legacy id because the
 * existing Boxes NFT already holds the legacy token ids.
 *
 * The broadcaster must own Boxes, RandomNumbers and ContestsManager.
 *
 * Env:
 *   PRIVATE_KEY       owner key
 *   CURRENT_CONTESTS  the Contests contract the app uses today
 *
 * Usage:
 *   forge script script/UpgradeContests.s.sol --rpc-url <base rpc> --broadcast --verify
 */
contract UpgradeContests is Script {
    function run() external returns (Contests contests) {
        uint256 key = vm.envUint("PRIVATE_KEY");
        address owner = vm.addr(key);
        Contests current = Contests(vm.envAddress("CURRENT_CONTESTS"));

        Boxes boxes = current.boxes();
        RandomNumbers randomNumbers = current.randomNumbers();
        ContestsManager manager = current.contestsManager();
        address oracle = address(current.gameScoreOracle());
        address treasury = current.treasury();
        uint256 firstContestId = current.contestIdCounter();

        require(boxes.owner() == owner, "broadcaster does not own Boxes");
        require(randomNumbers.owner() == owner, "broadcaster does not own RandomNumbers");
        require(manager.owner() == owner, "broadcaster does not own ContestsManager");
        require(boxes.contests() == current, "Boxes is not wired to CURRENT_CONTESTS");

        console.log("Boxes:          ", address(boxes));
        console.log("RandomNumbers:  ", address(randomNumbers));
        console.log("ContestsManager:", address(manager));
        console.log("Oracle:         ", oracle);
        console.log("Treasury:       ", treasury);
        console.log("First contest id:", firstContestId);

        vm.startBroadcast(key);
        contests = new Contests(treasury, boxes, current.gameScoreOracle(), manager, randomNumbers, firstContestId);
        boxes.setContests(contests);
        randomNumbers.setContests(address(contests));
        manager.setContestStorage(address(contests));
        vm.stopBroadcast();

        require(boxes.contests() == contests, "Boxes not repointed");
        require(address(randomNumbers.contests()) == address(contests), "RandomNumbers not repointed");
        require(manager.contestStorage() == contests, "ContestsManager not repointed");
        require(contests.nextTokenId() == boxes.totalSupply(), "token ids would collide");

        console.log("New Contests:   ", address(contests));
    }
}
