import test from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, maxUint256, type Address, type Hex, type TransactionReceipt } from "viem";
import { MANDATE_ABI, HSK_TESTNET } from "../../sdk/src/index.ts";
import { decisionFromTransaction, parsePaymentInput, resolveNetwork } from "../agent-pay-lib.ts";

const contract = "0x0000000000000000000000000000000000000001" as Address;
const other = "0x0000000000000000000000000000000000000002" as Address;
const hash = `0x${"ab".repeat(32)}` as Hex;
const payment = {mandate:"1",to:other,amount:"0.200001",category:"data"};
const input = parsePaymentInput(payment);
const event = (decision: 0|1, address = contract, amount = input.amount) => ({
  address,
  topics:encodeEventTopics({abi:MANDATE_ABI,eventName:"SpendDecision",args:{mandateId:1n,receiptId:4n}}),
  data:encodeAbiParameters([{type:"uint8"},{type:"uint16"},{type:"uint256"},{type:"address"},{type:"bytes32"}],[decision,decision ? 2 : 0,amount,other,input.category]),
});
const tx = (logs: ReturnType<typeof event>[], status = "success", transactionHash = hash) => ({status,transactionHash,logs,blockNumber:1n}) as unknown as TransactionReceipt;

test("payment input preserves exact units and hashes text references", () => {
  assert.equal(input.amount, 200001n);
  assert.equal(parsePaymentInput({...payment,ref:"invoice"}).ref.length, 66);
  const ref = `0x${"bb".repeat(32)}`;
  assert.equal(parsePaymentInput({...payment,ref}).ref, ref);
});
test("payment rejects invalid precision, ids, overflow, categories and references", () => {
  for (const bad of [{amount:"1.0000001"},{amount:"0"},{amount:(maxUint256+1n).toString()},{mandate:"0"},{mandate:(maxUint256+1n).toString()},{to:"0x0000000000000000000000000000000000000000"},{category:"😀".repeat(9)},{ref:"0x12"}]) assert.throws(()=>parsePaymentInput({...payment,...bad}));
});
test("network must be selected, never inferred from the RPC", () => {
  assert.equal(resolveNetwork("133").rpc, HSK_TESTNET.rpcUrl);
  assert.equal(resolveNetwork().chainId, 177);
  assert.throws(()=>resolveNetwork("31337"), /HSK_RPC_URL/);
  assert.equal(resolveNetwork("31337","http://localhost:8545").chainId,31337);
  assert.throws(()=>resolveNetwork("invalid","http://localhost:8545"));
});
test("Sepolia uses ETH, its own RPC and explorer", () => {
  const network = resolveNetwork("11155111");
  assert.equal(network.currency.symbol,"ETH"); assert.match(network.explorer ?? "", /sepolia\.etherscan\.io/);
  assert.equal(resolveNetwork("11155111","https://rpc.example").rpc,"https://rpc.example");
  assert.equal(resolveNetwork("177").currency.symbol,"HSK");
});
test("verified transaction must match the contract, request and actual decision", () => {
  assert.equal(decisionFromTransaction(tx([event(0)]),hash,contract,input).decision,0);
  assert.equal(decisionFromTransaction(tx([event(1)]),hash,contract,input).decision,1);
  assert.throws(()=>decisionFromTransaction(tx([event(0,other)]),hash,contract,input),/exactly one/);
  assert.throws(()=>decisionFromTransaction(tx([event(0),event(0)]),hash,contract,input),/exactly one/);
  assert.throws(()=>decisionFromTransaction(tx([event(0,contract,1n)]),hash,contract,input),/does not match/);
  assert.throws(()=>decisionFromTransaction(tx([event(0)],"reverted"),hash,contract,input),/reverted/);
  assert.throws(()=>decisionFromTransaction(tx([event(0)],"success",`0x${"cc".repeat(32)}`),hash,contract,input),/replaced/);
});
