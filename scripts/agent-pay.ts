/**
 * Make one bound-agent payment or perform an advisory check.
 * npm run pay -- --mandate 1 --to 0x... --amount 0.20 --category data [--ref text-or-bytes32] [--check]
 *
 * LEX_MANDATE_ADDRESS and LEX_AGENT_PRIVATE_KEY are required. HSK_CHAIN_ID defaults to 177;
 * HSK_RPC_URL defaults to the selected HashKey chain's RPC. Other chains require both explicitly.
 * APP_URL optionally links the receipt. Only 6-decimal tokens are supported.
 * Exit: 0 ALLOW/check allowed, 2 REFUSE/check refused, 1 error or unverified outcome.
 */
import { createPublicClient, createWalletClient, getAddress, http, isAddress, parseAbi, zeroAddress, type Chain, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { parseArgs } from "node:util";
import { MANDATE_ABI, REASON_CODES } from "../sdk/src/index.ts";
import { ZERO32, decisionFromTransaction, parsePaymentInput, resolveNetwork } from "./agent-pay-lib.ts";

async function main(): Promise<number> {
  const {values} = parseArgs({options:{mandate:{type:"string"},to:{type:"string"},amount:{type:"string"},category:{type:"string",default:"other"},ref:{type:"string"},check:{type:"boolean",default:false}}});
  const input = parsePaymentInput(values);
  const mandateRaw = process.env.LEX_MANDATE_ADDRESS;
  if (!mandateRaw || !isAddress(mandateRaw) || mandateRaw.toLowerCase() === zeroAddress) throw new Error("Set LEX_MANDATE_ADDRESS to a valid nonzero contract address.");
  const mandate = getAddress(mandateRaw);
  const key = process.env.LEX_AGENT_PRIVATE_KEY;
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("Set LEX_AGENT_PRIVATE_KEY to a valid 32-byte private key in your secure environment.");
  let account;
  try { account = privateKeyToAccount(key as Hex); } catch { throw new Error("LEX_AGENT_PRIVATE_KEY is not a valid private key."); }
  const network = resolveNetwork(process.env.HSK_CHAIN_ID, process.env.HSK_RPC_URL);
  const chain: Chain = {id:network.chainId,name:`Chain ${network.chainId}`,nativeCurrency:{name:"HSK",symbol:"HSK",decimals:18},rpcUrls:{default:{http:[network.rpc]}}};
  const client = createPublicClient({chain,transport:http(network.rpc)});
  const actualChain = await client.getChainId();
  if (actualChain !== network.chainId) throw new Error(`RPC chain ${actualChain} does not match HSK_CHAIN_ID ${network.chainId}.`);
  const [owner,,token] = await client.readContract({address:mandate,abi:MANDATE_ABI,functionName:"getMandate",args:[input.mandateId]});
  if (owner.toLowerCase() === zeroAddress) throw new Error("Mandate does not exist on the selected chain.");
  const decimals = await client.readContract({address:token,abi:parseAbi(["function decimals() view returns (uint8)"]),functionName:"decimals"});
  if (decimals !== 6) throw new Error(`This command supports 6-decimal tokens only; mandate token reports ${decimals}.`);
  const [allowed, reasonCode] = await client.readContract({address:mandate,abi:MANDATE_ABI,functionName:"canAgentSpend",args:[input.mandateId,account.address,input.amount,input.counterparty,input.category]});
  const reason = REASON_CODES[reasonCode] ?? `UNKNOWN_${reasonCode}`;
  if (values.check) {
    console.log(`Preflight only on chain ${actualChain}: ${allowed ? "would allow" : `would refuse (${reason})`}. Rules and agent state can change before mining; no transaction or receipt was created.`);
    return allowed ? 0 : 2;
  }
  if (reasonCode === 13) throw new Error("Agent is not bound to this mandate; spend would revert without a receipt.");
  console.log(`Chain ${actualChain}, mandate ${input.mandateId}, token ${token}. Preflight: ${allowed ? "allowed" : `refused (${reason})`}; the mined decision may differ.`);
  const wallet = createWalletClient({account,chain,transport:http(network.rpc)});
  const hash = await wallet.writeContract({account,chain,address:mandate,abi:MANDATE_ABI,functionName:"spend",args:[input.mandateId,input.amount,input.counterparty,input.category,input.ref,ZERO32]});
  console.log(`Submitted transaction ${hash}. Check this hash if confirmation fails or times out.`);
  const tx = await client.waitForTransactionReceipt({hash});
  const event = decisionFromTransaction(tx,hash,mandate,input);
  const receipt = await client.readContract({address:mandate,abi:MANDATE_ABI,functionName:"getReceipt",args:[event.receiptId],blockNumber:tx.blockNumber});
  if (receipt.receiptId !== event.receiptId || receipt.mandateId !== input.mandateId || receipt.amount !== input.amount || receipt.counterparty.toLowerCase() !== input.counterparty.toLowerCase() || receipt.category.toLowerCase() !== input.category.toLowerCase() || receipt.ref.toLowerCase() !== input.ref.toLowerCase() || receipt.agent.toLowerCase() !== account.address.toLowerCase() || receipt.decision !== event.decision || receipt.reasonCode !== event.reasonCode) throw new Error(`Confirmed transaction ${hash} produced an inconsistent on-chain receipt; inspect it before relying on the result.`);
  const decision = event.decision === 0 ? "ALLOW" : "REFUSE";
  console.log(`${decision}${event.decision === 1 ? ` (${REASON_CODES[event.reasonCode] ?? `UNKNOWN_${event.reasonCode}`})` : ""}, receipt ${event.receiptId}`);
  const appUrl = process.env.APP_URL?.replace(/\/$/, "");
  if (appUrl) console.log(`${appUrl}/r/${event.receiptId}`);
  if (network.explorer) console.log(`${network.explorer}/tx/${hash}`);
  return event.decision === 0 ? 0 : 2;
}
main().then(code => {process.exitCode=code;}).catch(error => {console.error(error instanceof Error ? error.message : "Payment command failed.");process.exitCode=1;});
