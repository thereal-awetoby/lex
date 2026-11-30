import { http, createConfig } from "wagmi";
import { NETWORKS } from "./contracts";
export const config = createConfig({
  chains: [NETWORKS.mainnet.chain, NETWORKS.testnet.chain],
  transports: {
    [NETWORKS.mainnet.chainId]: http(NETWORKS.mainnet.rpcUrl),
    [NETWORKS.testnet.chainId]: http(NETWORKS.testnet.rpcUrl),
  },
});
