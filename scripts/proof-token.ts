import { getAddress } from "viem";
import { ETH_SEPOLIA, HSK_MAINNET, HSK_TESTNET } from "../sdk/src/constants.ts";

/** Explicit token takes precedence; local chains require one. */
export function resolveProofToken(chainId: number, override?: string): `0x${string}` {
  const defaultToken = chainId === HSK_MAINNET.id ? HSK_MAINNET.tokens.USDT
    : chainId === HSK_TESTNET.id ? HSK_TESTNET.tokens.USDC_E
    : chainId === ETH_SEPOLIA.id ? ETH_SEPOLIA.tokens.USDC : "";
  const token = override || defaultToken;
  if (!token) throw new Error(`Set TOKEN_ADDRESS for chain ${chainId}`);
  return getAddress(token);
}
