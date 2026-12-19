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
 *   PRIVATE_KEY             owner key
 *   CURRENT_CONTESTS        the Contests contract the app uses today
 *   ORACLE_SUBSCRIPTION_ID  optional, score passthrough config
 *   ORACLE_GAS_LIMIT        optional
 *   ORACLE_JOB_ID           optional
 *
 * The new contracts are owned by the broadcasting key. Transfer ownership to a
 * multisig afterwards if one is used.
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

        // optional oracle request config for the score passthroughs (the CRE
        // oracle ignores these values; a Functions oracle needs them)
        uint64 subId = uint64(vm.envOr("ORACLE_SUBSCRIPTION_ID", uint256(0)));
        uint32 gasLimit = uint32(vm.envOr("ORACLE_GAS_LIMIT", uint256(0)));
        bytes32 jobId = vm.envOr("ORACLE_JOB_ID", bytes32(0));

        vm.startBroadcast(key);
        d.randomNumbers = new RandomNumbers(vrfWrapper);
        d.quartersOnly = new QuartersOnlyPayoutStrategy();
        d.scoreChanges = new ScoreChangesPayoutStrategy();
        // Point Boxes at the address the next deployment will get before that
        // deployment happens. This closes the legacy mint window first, so no
        // legacy createContest can land between reading the supply and deploying.
        address predicted = vm.computeCreateAddress(owner, vm.getNonce(owner) + 1);
        boxes.setContests(Contests(predicted));
        d.contests = new Contests(
            current.treasury(), boxes, current.gameScoreOracle(), manager, d.randomNumbers, firstContestId
        );
        require(address(d.contests) == predicted, "unexpected Contests address");
        d.contests.setApprovedStrategy(address(d.quartersOnly), true);
        d.contests.setApprovedStrategy(address(d.scoreChanges), true);
        if (subId != 0 || gasLimit != 0 || jobId != bytes32(0)) {
            d.contests.setOracleRequestConfig(subId, gasLimit, jobId);
        }
        d.randomNumbers.setContests(address(d.contests));
        manager.setContestStorage(address(d.contests));
        vm.stopBroadcast();

        require(boxes.contests() == d.contests, "Boxes not repointed");
        require(manager.contestStorage() == d.contests, "ContestsManager not repointed");
        require(address(d.randomNumbers.contests()) == address(d.contests), "RandomNumbers not wired");
        require(d.contests.nextTokenId() >= boxes.totalSupply(), "token ids would collide");

        console.log("New Contests:      ", address(d.contests));
        console.log("New RandomNumbers: ", address(d.randomNumbers));
        console.log("QuartersOnly:      ", address(d.quartersOnly));
        console.log("ScoreChanges:      ", address(d.scoreChanges));
    }
}
