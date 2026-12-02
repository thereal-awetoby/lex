import { getAddress, isAddress, keccak256, maxUint256, parseEventLogs, parseUnits, stringToHex, zeroAddress, type Address, type Hex, type TransactionReceipt } from "viem";
import { ETH_SEPOLIA, HSK_MAINNET, HSK_TESTNET, MANDATE_ABI, encodeCategory } from "../sdk/src/index.ts";

export const ZERO32 = `0x${"00".repeat(32)}` as Hex;
export interface PaymentInput { mandateId: bigint; counterparty: Address; amount: bigint; category: Hex; ref: Hex }

export function parsePaymentInput(args: {mandate?: string; to?: string; amount?: string; category?: string; ref?: string}): PaymentInput {
  if (!args.mandate || !/^\d{1,78}$/.test(args.mandate)) throw new Error("Pass --mandate with a positive uint256 mandate id.");
  const mandateId = BigInt(args.mandate);
  if (mandateId === 0n || mandateId > maxUint256) throw new Error("Mandate id must be a positive uint256.");
  if (!args.to || !isAddress(args.to) || args.to.toLowerCase() === zeroAddress) throw new Error("Pass --to with a valid nonzero counterparty address.");
  if (!args.amount || args.amount.length > 86 || !/^\d+(?:\.\d{1,6})?$/.test(args.amount)) throw new Error("Pass --amount as a positive token amount with at most 6 decimals.");
  const amount = parseUnits(args.amount, 6);
  if (amount <= 0n || amount > maxUint256) throw new Error("Amount must be positive and fit in uint256 token units.");
  const category = args.category ?? "other";
  if (!category || new TextEncoder().encode(category).length > 32) throw new Error("Category must be 1–32 UTF-8 bytes.");
  let ref: Hex = ZERO32;
  if (args.ref) {
    if (args.ref.startsWith("0x")) {
      if (!/^0x[0-9a-fA-F]{64}$/.test(args.ref)) throw new Error("A hex reference must be exactly 32 bytes.");
      ref = args.ref as Hex;
    } else ref = keccak256(stringToHex(args.ref));
  }
  return {mandateId, counterparty: getAddress(args.to), amount, category: encodeCategory(category), ref};
}

/** Never infer the intended network from an RPC, which might point at an unexpected chain. */
export function resolveNetwork(chainIdValue?: string, rpcValue?: string) {
  const raw = chainIdValue || "177";
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) <= 0) throw new Error("HSK_CHAIN_ID must be a positive chain id.");
  const chainId = Number(raw);
  const network = chainId === 177 ? HSK_MAINNET : chainId === 133 ? HSK_TESTNET : chainId === ETH_SEPOLIA.id ? ETH_SEPOLIA : undefined;
  if (!network && !rpcValue) throw new Error("Set HSK_RPC_URL explicitly for non-HashKey chains.");
  return {chainId, rpc: rpcValue || network!.rpcUrl, explorer: network?.explorerUrl, currency: chainId === ETH_SEPOLIA.id ? {name:"Ether",symbol:"ETH",decimals:18} as const : {name:"HSK",symbol:"HSK",decimals:18} as const};
}

/** Only accept a unique decision emitted by the expected contract for this exact request. */
export function decisionFromTransaction(tx: TransactionReceipt, hash: Hex, mandate: Address, input: PaymentInput) {
  if (tx.transactionHash.toLowerCase() !== hash.toLowerCase()) throw new Error("Transaction was replaced; inspect its replacement before relying on the result.");
  if (tx.status !== "success") throw new Error("Transaction reverted; no payment decision was confirmed.");
  const logs = parseEventLogs({abi: MANDATE_ABI, eventName: "SpendDecision", logs: tx.logs.filter(log => log.address.toLowerCase() === mandate.toLowerCase())});
  if (logs.length !== 1) throw new Error("Expected exactly one SpendDecision event from the mandate contract.");
  const event = logs[0].args;
  if (event.receiptId === 0n || event.mandateId !== input.mandateId || event.amount !== input.amount || event.counterparty.toLowerCase() !== input.counterparty.toLowerCase() || event.category.toLowerCase() !== input.category.toLowerCase()) throw new Error("SpendDecision event does not match the submitted payment.");
  if (event.decision !== 0 && event.decision !== 1) throw new Error(`Unexpected spend decision ${event.decision}.`);
  return event;
}
