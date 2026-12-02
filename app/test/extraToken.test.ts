import test from "node:test";
import assert from "node:assert/strict";
import {parseExtraToken, verifyExtraToken} from "../src/lib/extraToken.ts";
import {tokenSymbol} from "../src/lib/law.ts";
import {assertRpcChain, resolveNetwork} from "../../mcp/src/network.ts";
const known = {USDT:"0x0000000000000000000000000000000000000001", USDC_E:"0x0000000000000000000000000000000000000002"};
const address="0x1234567890abcdef1234567890abcdef12345678";
test("optional extra token is validated and symbol lookup is case insensitive",()=>{
 assert.deepEqual(parseExtraToken(undefined,undefined,known),{});
 const extra=parseExtraToken(address," tUSD ",known).token!;
 assert.equal(extra.symbol,"tUSD"); assert.equal(tokenSymbol(address.toUpperCase().replace("0X","0x"),{...known,EXTRA:extra}),"tUSD");
 assert.equal(tokenSymbol(known.USDT,{...known,EXTRA:extra}),"USDT"); assert.equal(tokenSymbol("0x0000000000000000000000000000000000000004",{...known,EXTRA:extra}),"tokens");
 assert.equal(parseExtraToken(address,undefined,known).token?.symbol,"tokens");
 for(const [a,s] of [["bad","tUSD"],["0x0000000000000000000000000000000000000000","tUSD"],[known.USDT,"alias"],[address,"bad\nname"],[undefined,"tUSD"]] as const) assert.ok(parseExtraToken(a,s,known).error);
});
test("extra token verification fails closed for unavailable, wrong chain or decimals",async()=>{
 await verifyExtraToken({expectedChain:133,getChainId:async()=>133,readDecimals:async()=>6});
 await assert.rejects(verifyExtraToken({expectedChain:133,getChainId:async()=>177,readDecimals:async()=>6}),/RPC chain/);
 await assert.rejects(verifyExtraToken({expectedChain:133,getChainId:async()=>133,readDecimals:async()=>18}),/18 decimals/);
 await assert.rejects(verifyExtraToken({expectedChain:133,getChainId:async()=>133,readDecimals:async()=>{throw new Error("RPC unavailable");}}),/RPC unavailable/);
});
test("MCP selects a configured chain and rejects RPC mismatches",()=>{
 assert.equal(resolveNetwork().id,177);
 assert.equal(resolveNetwork("133").id,133);
 assert.equal(resolveNetwork("11155111").id,11155111);
 assert.equal(resolveNetwork("11155111").currency.symbol,"ETH");
 assert.throws(()=>resolveNetwork("31337"),/HSK_RPC_URL/);
 assert.equal(resolveNetwork("31337","http://localhost:8545").id,31337);
 assert.throws(()=>resolveNetwork("oops","http://localhost:8545"));
 assert.doesNotThrow(()=>assertRpcChain(133,133));
 assert.throws(()=>assertRpcChain(133,177),/does not match/);
});
