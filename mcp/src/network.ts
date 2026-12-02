import { ETH_SEPOLIA, HSK_MAINNET, HSK_TESTNET } from "@lex/sdk";

/** Configuration determines the intended chain; the RPC is checked, not trusted to select it. */
export function resolveNetwork(chainIdValue?: string, rpcValue?: string) {
  const raw = chainIdValue || String(HSK_MAINNET.id);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) <= 0) throw new Error("HSK_CHAIN_ID must be a positive chain ID.");
  const id = Number(raw);
  const known = id === HSK_MAINNET.id ? HSK_MAINNET : id === HSK_TESTNET.id ? HSK_TESTNET : id === ETH_SEPOLIA.id ? ETH_SEPOLIA : undefined;
  if (!known && !rpcValue) throw new Error("Set HSK_RPC_URL for non-HashKey chains.");
  return { id, name: known?.name ?? `Chain ${id}`, rpcUrl: rpcValue || known!.rpcUrl, currency: id === ETH_SEPOLIA.id ? {name:"Ether",symbol:"ETH",decimals:18} as const : {name:"HSK",symbol:"HSK",decimals:18} as const };
}
export function assertRpcChain(expected: number, actual: number) {
  if (actual !== expected) throw new Error(`RPC chain ${actual} does not match HSK_CHAIN_ID ${expected}.`);
}
