// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import {Script, console} from "forge-std/Script.sol";

interface ILegacyContests {
    function processPayouts(uint256 contestId) external;
    function fetchRandomValues(uint256 contestId) external payable;
    function isRandomValuesSet(uint256 contestId) external view returns (bool);
    function getPayoutStats(uint256 contestId) external view returns (uint256, uint256);
}

interface IERC20Min {
    function transfer(address to, uint256 amount) external returns (bool);
}

/// One-off settlement of legacy squares contests. STEP=1|2|3.
contract LegacyCleanup is Script {
    ILegacyContests constant C = ILegacyContests(0x55d8F49307192e501d9813fC4d116a79f66cffae);
    address constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address constant DEGEN = 0x4ed4E862860beD51a9570b96d89aF5E1B0Efefed;

    function _payOnce(uint256 id) internal {
        (uint256 made,) = C.getPayoutStats(id);
        require(made == 0, "contest already has payouts; refusing to call again");
        C.processPayouts(id);
        console.log("processPayouts", id);
    }

    function run() external {
        uint256 key = vm.envUint("PRIVATE_KEY");
        uint256 step = vm.envUint("STEP");
        vm.startBroadcast(key);
        if (step == 1) {
            _payOnce(60);
            _payOnce(76);
            _payOnce(9);
            _payOnce(82);
            uint256[3] memory full = [uint256(8), 15, 72];
            for (uint256 i = 0; i < 3; i++) {
                C.fetchRandomValues{value: 0.00003 ether}(full[i]); // excess is refunded
                console.log("fetchRandomValues", full[i]);
            }
        } else if (step == 2) {
            require(IERC20Min(USDC).transfer(address(C), 1_400_000), "usdc");
            require(IERC20Min(DEGEN).transfer(address(C), 100 ether), "degen");
            _payOnce(2);
            _payOnce(61);
            _payOnce(36);
        } else if (step == 3) {
            uint256[3] memory full = [uint256(8), 15, 72];
            for (uint256 i = 0; i < 3; i++) {
                require(C.isRandomValuesSet(full[i]), "numbers not assigned yet");
                _payOnce(full[i]);
            }
        }
        vm.stopBroadcast();
    }
}
