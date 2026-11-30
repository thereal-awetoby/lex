/** Run only against the isolated Anvil chain deployed by CI; never against a live network. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createPublicClient, createWalletClient, http, parseAbi, parseUnits, type Chain, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ExceptionMode, Lex, SettlementRail } from "../../sdk/src/index.ts";

async function main() {
  const rpc = process.env.HSK_RPC_URL;
  if (!rpc || !/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(rpc)) throw new Error("Integration test requires a loopback-only Anvil RPC.");
  const publicClient=createPublicClient({transport:http(rpc)});
  if (await publicClient.getChainId() !== 31337) throw new Error("Integration test requires chain 31337.");
  const mandate = process.env.LEX_MANDATE_ADDRESS as Hex;
  const token = process.env.TOKEN_ADDRESS as Hex;
  const ownerKey = process.env.DEPLOYER_PRIVATE_KEY as Hex;
  const agentKey = process.env.AGENT_PRIVATE_KEY as Hex;
  if (!mandate || !token || !ownerKey || !agentKey) throw new Error("Set local Mandate, token and Anvil test keys.");
  const owner=privateKeyToAccount(ownerKey), agent=privateKeyToAccount(agentKey);
  const chain:Chain={id:31337,name:"Anvil",nativeCurrency:{name:"Ether",symbol:"ETH",decimals:18},rpcUrls:{default:{http:[rpc]}}};
  const wallet=createWalletClient({account:owner,chain,transport:http(rpc)});
  const mintHash=await wallet.writeContract({account:owner,chain,address:token,abi:parseAbi(["function mint(address,uint256)"]),functionName:"mint",args:[owner.address,parseUnits("10",6)]});
  assert.equal((await publicClient.waitForTransactionReceipt({hash:mintHash})).status,"success");
  const lex=new Lex({mandateAddress:mandate,rpcUrl:rpc,chain}).connect(wallet);
  const {mandateId}=await lex.createMandate({token,agents:[agent.address],rules:{perTxCap:parseUnits("1",6),rollingWindowCap:parseUnits("5",6),rollingWindowDuration:86400n,perCounterpartyCap:0n,perCategoryCap:0n,cooldownSeconds:0n,activeWindowStart:0n,activeWindowEnd:0n,minCounterpartyTier:0n,absoluteCeiling:parseUnits("2",6),exceptionMode:ExceptionMode.HARD_LAW,preferredRail:SettlementRail.DIRECT,exceptionApprovalThreshold:0,exceptionTimeDelay:0n,timelockForRuleChange:0n}});
  await lex.fund(mandateId,parseUnits("3",6));
  const run=(amount:string,extra:string[]=[],env:Record<string,string>={})=>spawnSync(process.execPath,["node_modules/tsx/dist/cli.mjs","scripts/agent-pay.ts","--mandate",mandateId.toString(),"--to",owner.address,"--amount",amount,"--category","data",...extra],{encoding:"utf8",env:{...process.env,LEX_MANDATE_ADDRESS:mandate,LEX_AGENT_PRIVATE_KEY:agentKey,HSK_CHAIN_ID:"31337",HSK_RPC_URL:rpc,...env}});
  let result=run("0.20",["--check"]); assert.equal(result.status,0,result.stderr); assert.match(result.stdout,/Preflight only.*would allow/); assert.doesNotMatch(result.stdout,/Submitted transaction/);
  result=run("1.5",["--check"]); assert.equal(result.status,2,result.stderr); assert.match(result.stdout,/would refuse/); assert.doesNotMatch(result.stdout,/Submitted transaction/);
  result=run("0.20",["--ref","invoice"]); assert.equal(result.status,0,result.stderr); assert.match(result.stdout,/Submitted transaction 0x[0-9a-f]{64}/); assert.match(result.stdout,/ALLOW, receipt \d+/);
  result=run("1.5"); assert.equal(result.status,2,result.stderr); assert.match(result.stdout,/Submitted transaction/); assert.match(result.stdout,/REFUSE \(OVER_TX_CAP\), receipt \d+/);
  result=run("0.20",[],{LEX_AGENT_PRIVATE_KEY:ownerKey}); assert.equal(result.status,1,result.stderr); assert.match(result.stderr,/not bound/); assert.doesNotMatch(result.stdout,/Submitted transaction/);
  result=run("0.20",[],{HSK_CHAIN_ID:"177"}); assert.equal(result.status,1,result.stderr); assert.match(result.stderr,/does not match/); assert.doesNotMatch(result.stdout,/Submitted transaction/);
  console.log("Agent payment CLI: local ALLOW, REFUSE, advisory checks, unbound agent and chain mismatch passed.");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
