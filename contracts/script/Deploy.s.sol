// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import {MandateFactory} from "../src/MandateFactory.sol";

contract Deploy is Script {
    function run() external {
        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        // The observed chain head is a conservative starting point for log queries,
        // not the mined deployment block. Verify the transaction receipt after broadcast.
        uint256 startBlock = block.number;
        vm.startBroadcast(deployerKey);
        MandateFactory factory = new MandateFactory();
        vm.stopBroadcast();

        address mandate = address(factory.mandate());
        console.log("MandateFactory:", address(factory));
        console.log("Mandate:       ", mandate);
        console.log("Log scan start block (not receipt block):", startBlock);
        console.log("App settings:");
        console.log(string.concat("NEXT_PUBLIC_MANDATE_ADDRESS=", vm.toString(mandate)));
        console.log(string.concat("NEXT_PUBLIC_DEPLOY_BLOCK=", vm.toString(startBlock)));
        console.log(string.concat("NEXT_PUBLIC_CHAIN_ID=", vm.toString(block.chainid)));
        if (block.chainid != 177 && block.chainid != 133) {
            console.log("Note: the app only supports chain IDs 177 and 133.");
        }
        console.log("Proof run:");
        console.log(string.concat("LEX_MANDATE_ADDRESS=", vm.toString(mandate)));
    }
}
