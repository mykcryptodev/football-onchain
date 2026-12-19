// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Script, console} from "forge-std/Script.sol";
import {Boxes} from "../contracts/src/Boxes.sol";
import {Contests} from "../contracts/src/Contests.sol";
import {ContestsManager} from "../contracts/src/ContestsManager.sol";
import {GameScoreOracle} from "../contracts/src/GameScoreOracle.sol";
import {RandomNumbers} from "../contracts/src/RandomNumbers.sol";

/**
 * Deploys a new squares stack (Boxes, ContestsManager, RandomNumbers, Contests)
 * next to the existing one. The score oracle and payout strategies are reused.
 *
 * Contest ids continue from the legacy Contests contract, so ids stay unique
 * across both deployments and the app can route by id.
 *
 * Env:
 *   PRIVATE_KEY        deployer key (becomes owner of every new contract)
 *   LEGACY_CONTESTS    existing Contests address; supplies the oracle, treasury,
 *                      VRF wrapper and first contest id defaults
 *   TREASURY           optional override; defaults to legacy treasury
 *   GAME_SCORE_ORACLE  optional override; defaults to legacy oracle
 *   VRF_WRAPPER        optional override; defaults to legacy RandomNumbers' wrapper
 *   FIRST_CONTEST_ID   optional override; defaults to legacy contestIdCounter
 */
contract DeployBoxesV2 is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        Contests legacy = Contests(vm.envAddress("LEGACY_CONTESTS"));

        address treasury = vm.envOr("TREASURY", legacy.treasury());
        address oracle = vm.envOr("GAME_SCORE_ORACLE", address(legacy.gameScoreOracle()));
        address vrfWrapper = vm.envOr("VRF_WRAPPER", legacy.randomNumbers().getVRFWrapperAddress());
        uint256 firstContestId = vm.envOr("FIRST_CONTEST_ID", legacy.contestIdCounter());

        console.log("Deployer:", vm.addr(deployerKey));
        console.log("Treasury:", treasury);
        console.log("Oracle:", oracle);
        console.log("VRF wrapper:", vrfWrapper);
        console.log("First contest id:", firstContestId);

        vm.startBroadcast(deployerKey);

        Boxes boxes = new Boxes();
        ContestsManager manager = new ContestsManager();
        RandomNumbers randomNumbers = new RandomNumbers(vrfWrapper);
        Contests contests = new Contests(
            treasury,
            boxes,
            GameScoreOracle(oracle),
            manager,
            randomNumbers,
            firstContestId
        );

        boxes.setContests(contests);
        randomNumbers.setContests(address(contests));
        manager.setContestStorage(address(contests));

        vm.stopBroadcast();

        console.log("Boxes:", address(boxes));
        console.log("ContestsManager:", address(manager));
        console.log("RandomNumbers:", address(randomNumbers));
        console.log("Contests:", address(contests));
    }
}
