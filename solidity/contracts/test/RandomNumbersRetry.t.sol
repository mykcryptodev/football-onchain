// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "forge-std/Test.sol";
import "../src/RandomNumbers.sol";
import "./DummyVRF.sol";

contract RandomNumbersRetryTest is Test {
    uint256 public callbacks;
    function fulfillRandomNumbers(uint256 id, uint8[] memory rows, uint8[] memory cols) external {
        assertEq(id, 9);
        assertEq(rows.length, 10);
        assertEq(cols.length, 10);
        callbacks++;
    }
    function testSupersededRequestCannotFulfillLatestLock() public {
        DummyVRF wrapper = new DummyVRF();
        RandomNumbers rn = new RandomNumbers(address(wrapper));
        rn.setContests(address(this));
        vm.mockCall(address(wrapper), abi.encodeWithSignature("calculateRequestPriceNative(uint32,uint32)", uint32(250000), uint32(2)), abi.encode(uint256(0.001 ether)));
        vm.deal(address(this), 1 ether);
        bytes memory selector = abi.encodeWithSignature("requestRandomWordsInNative(uint32,uint16,uint32,bytes)");
        vm.mockCall(address(wrapper), selector, abi.encode(uint256(11)));
        rn.requestRandomNumbers{value: 0.001 ether}(9, address(this));
        vm.mockCall(address(wrapper), selector, abi.encode(uint256(12)));
        rn.requestRandomNumbers{value: 0.001 ether}(9, address(this));
        uint256[] memory words = new uint256[](2);
        words[0] = 123; words[1] = 456;
        vm.prank(address(wrapper));
        rn.rawFulfillRandomWords(11, words);
        assertEq(callbacks, 0);
        assertEq(rn.latestRequest(9), 12);
        vm.prank(address(wrapper));
        rn.rawFulfillRandomWords(12, words);
        assertEq(callbacks, 1);
        assertEq(rn.latestRequest(9), 0);
        vm.prank(address(wrapper));
        rn.rawFulfillRandomWords(12, words);
        assertEq(callbacks, 1);
    }
}
