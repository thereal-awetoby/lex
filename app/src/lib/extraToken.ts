import { getAddress, isAddress, zeroAddress, type Address } from "viem";

export type ExtraToken = { address: Address; symbol: string };
export function parseExtraToken(addressInput: string | undefined, symbolInput: string | undefined, known: {USDT?: string; USDC_E?: string}): {token?: ExtraToken; error?: string} {
  const address = addressInput?.trim();
  if (!address) return symbolInput?.trim() ? {error:"NEXT_PUBLIC_TOKEN_SYMBOL requires NEXT_PUBLIC_TOKEN_ADDRESS."} : {};
  if (!isAddress(address) || address.toLowerCase() === zeroAddress) return {error:"NEXT_PUBLIC_TOKEN_ADDRESS must be a valid nonzero address."};
  if ([known.USDT,known.USDC_E].some(a=>a && a.toLowerCase()===address.toLowerCase())) return {error:"The extra token duplicates a built-in token address; use the built-in option."};
  const symbol = symbolInput?.trim() || "tokens";
  if (symbol.length > 24 || /[\x00-\x1f\x7f-\x9f]/.test(symbol)) return {error:"NEXT_PUBLIC_TOKEN_SYMBOL must be at most 24 characters without control characters."};
  return {token:{address:getAddress(address),symbol}};
}

export const DECIMALS_ABI = [{type:"function",name:"decimals",stateMutability:"view",inputs:[],outputs:[{type:"uint8"}]}] as const;

/** Re-check before submitting: a cached UI lookup is not a transaction guarantee. */
export async function verifyExtraToken(input: {expectedChain: number; getChainId: () => Promise<number>; readDecimals: () => Promise<number>}) {
  if (await input.getChainId() !== input.expectedChain) throw new Error("RPC chain does not match the configured app chain.");
  const decimals = await input.readDecimals();
  if (decimals !== 6) throw new Error(`Configured token reports ${decimals} decimals; this console requires 6.`);
}
