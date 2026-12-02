import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createServer} from "node:http";
import {relayHandlers} from "../src/lib/relay.ts";
import {NETWORKS, pathOn} from "../src/config/contracts.ts";

const addr1="0x1111111111111111111111111111111111111111", addr2="0x2222222222222222222222222222222222222222";
const key="0x"+"1".repeat(64);
const envKeys=["NEXT_PUBLIC_CHAIN_ID","NEXT_PUBLIC_MANDATE_ADDRESS","NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS","NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS","NEXT_PUBLIC_DEFAULT_NETWORK"];
function redirects(env:Record<string,string>) {
 const script=`const c=require('./app/next.config.js');c.redirects().then(x=>console.log(JSON.stringify(x)))`;
 const clean={...process.env}; envKeys.forEach(k=>delete clean[k]);
 return JSON.parse(execFileSync(process.execPath,["-e",script],{env:{...clean,...env},encoding:"utf8"}));
}
test("per-network paths and wallet chains remain distinct",()=>{
 assert.equal(NETWORKS.mainnet.chainId,177); assert.equal(NETWORKS.testnet.chainId,133);
 assert.equal(pathOn(NETWORKS.mainnet,"/r/7"),"/r/7"); assert.equal(pathOn(NETWORKS.testnet,"/r/7"),"/testnet/r/7");
 assert.equal(pathOn(NETWORKS.testnet,"/"),"/testnet");
});
test("testnet-only redirects do not transfer network-specific IDs or API requests",()=>{
 const rules=redirects({NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS:addr2});
 assert.deepEqual(rules.map((r:any)=>r.source),["/","/console"]);
 assert.deepEqual(rules[1].missing,[{type:"query",key:"m"}]);
 assert.deepEqual(redirects({NEXT_PUBLIC_MANDATE_ADDRESS:addr1,NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS:addr2}),[]);
 assert.deepEqual(redirects({}),[]);
 assert.deepEqual(redirects({NEXT_PUBLIC_CHAIN_ID:"133",NEXT_PUBLIC_MANDATE_ADDRESS:addr2}).map((r:any)=>r.source),["/","/console"]);
});
test("relayers isolate keys, mandate allowlists and reject malformed requests",async()=>{
 const original={...process.env};
 try {
  delete process.env.NEXT_PUBLIC_CHAIN_ID;
  process.env.RELAYER_PRIVATE_KEY=key; process.env.RELAY_MANDATE_IDS="1";
  delete process.env.TESTNET_RELAYER_PRIVATE_KEY; process.env.TESTNET_RELAY_MANDATE_IDS="2";
  const main=relayHandlers({...NETWORKS.mainnet,mandate:addr1});
  let testRelay=relayHandlers({...NETWORKS.testnet,mandate:addr2});
  assert.equal((await (await main.GET()).json()).enabled,true);
  assert.equal((await (await testRelay.GET()).json()).enabled,false);
  assert.equal((await testRelay.POST(new Request("http://example/",{method:"POST",body:"{}"}))).status,503);
  process.env.TESTNET_RELAYER_PRIVATE_KEY=key;
  testRelay=relayHandlers({...NETWORKS.testnet,mandate:addr2});
  const status=await (await testRelay.GET()).json();
  assert.equal(status.chainId,133); assert.equal(status.mandateContract,addr2); assert.deepEqual(status.mandateIds,["2"]);
  assert.equal((await testRelay.POST(new Request("http://example/",{method:"POST",body:"{}"}))).status,400);
  const intent={mandateId:"1",amount:"1",counterparty:addr1,category:"0x"+"00".repeat(32),ref:"0x"+"00".repeat(32),hspOrderId:"0x"+"00".repeat(32),nonce:"0",deadline:"1"};
  assert.equal((await testRelay.POST(new Request("http://example/",{method:"POST",body:JSON.stringify({intent,signature:"0x"+"00".repeat(65)})}))).status,403);
 } finally { for(const k of ["NEXT_PUBLIC_CHAIN_ID","RELAYER_PRIVATE_KEY","RELAY_MANDATE_IDS","TESTNET_RELAYER_PRIVATE_KEY","TESTNET_RELAY_MANDATE_IDS"]) {if(original[k]===undefined) delete process.env[k]; else process.env[k]=original[k];} }
});

test("testnet relayer rejects an RPC that reports the mainnet chain",async()=>{
 const server=createServer((req,res)=>{let body=""; req.on("data",chunk=>body+=chunk); req.on("end",()=>{const r=JSON.parse(body);res.setHeader("Content-Type","application/json");res.end(JSON.stringify({jsonrpc:"2.0",id:r.id,result:"0xb1"}));});});
 await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
 const old=process.env.TESTNET_RELAYER_PRIVATE_KEY;
 try {
  process.env.TESTNET_RELAYER_PRIVATE_KEY=key; delete process.env.TESTNET_RELAY_MANDATE_IDS;
  const port=(server.address() as {port:number}).port;
  const relay=relayHandlers({...NETWORKS.testnet,mandate:addr2,rpcUrl:`http://127.0.0.1:${port}`});
  const intent={mandateId:"1",amount:"1",counterparty:addr1,category:"0x"+"00".repeat(32),ref:"0x"+"00".repeat(32),hspOrderId:"0x"+"00".repeat(32),nonce:"0",deadline:"1"};
  const response=await relay.POST(new Request("http://example/",{method:"POST",body:JSON.stringify({intent,signature:"0x"+"00".repeat(65)})}));
  assert.equal(response.status,502); const body=await response.json(); assert.equal(body.relayed,false); assert.match(body.error,/RPC chain ID/);
 } finally {if(old===undefined) delete process.env.TESTNET_RELAYER_PRIVATE_KEY;else process.env.TESTNET_RELAYER_PRIVATE_KEY=old; await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
});

test("public configuration isolates network-specific values and migrates legacy testnet settings",()=>{
 const clean={...process.env}; for(const k of Object.keys(clean)) if(k.startsWith("NEXT_PUBLIC_")) delete clean[k];
 const read=(env:Record<string,string>)=>JSON.parse(execFileSync(process.execPath,["--import","tsx","-e",`const {NETWORKS}=require('./app/src/config/contracts.ts'); console.log(JSON.stringify(NETWORKS,(_,v)=>typeof v==='bigint'?v.toString():v))`],{env:{...clean,...env},encoding:"utf8"}));
 const both=read({NEXT_PUBLIC_MANDATE_ADDRESS:addr1,NEXT_PUBLIC_DEPLOY_BLOCK:"11",NEXT_PUBLIC_DEMO_MANDATE_ID:"3",NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS:addr2,NEXT_PUBLIC_TESTNET_DEPLOY_BLOCK:"22",NEXT_PUBLIC_TESTNET_DEMO_MANDATE_ID:"4",NEXT_PUBLIC_TESTNET_TOKEN_ADDRESS:"0x3333333333333333333333333333333333333333",NEXT_PUBLIC_TESTNET_TOKEN_SYMBOL:"tUSD"});
 assert.equal(both.mainnet.mandate.toLowerCase(),addr1); assert.equal(both.mainnet.deployBlock,"11"); assert.equal(both.mainnet.demoMandateId,"3"); assert.equal(both.mainnet.tokens.EXTRA,undefined);
 assert.equal(both.testnet.mandate.toLowerCase(),addr2); assert.equal(both.testnet.deployBlock,"22"); assert.equal(both.testnet.demoMandateId,"4"); assert.equal(both.testnet.tokens.EXTRA.symbol,"tUSD");
 const legacy=read({NEXT_PUBLIC_CHAIN_ID:"133",NEXT_PUBLIC_MANDATE_ADDRESS:addr2,NEXT_PUBLIC_DEMO_MANDATE_ID:"4"});
 assert.equal(legacy.mainnet.mandate,""); assert.equal(legacy.testnet.mandate.toLowerCase(),addr2); assert.equal(legacy.testnet.demoMandateId,"4");
});

const CIRCLE_SEPOLIA_USDC="0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";
test("Sepolia uses its own chain, paths, ETH and Circle test USDC",()=>{
 const net=NETWORKS.sepolia;
 assert.equal(net.chainId,11155111); assert.equal(net.chain.nativeCurrency.symbol,"ETH");
 assert.equal(net.chain.testnet,true); assert.equal(net.chain.blockExplorers?.default.name,"Etherscan");
 assert.equal(pathOn(net,"/r/7"),"/sepolia/r/7"); assert.equal(pathOn(net,"/"),"/sepolia");
 assert.equal(net.tokens.USDT,undefined); assert.equal(net.tokens.USDC_E,undefined);
 assert.equal(net.tokens.EXTRA?.address,CIRCLE_SEPOLIA_USDC); assert.equal(net.tokens.EXTRA?.symbol,"USDC");
});
test("Sepolia settings and token overrides are independent of other networks",()=>{
 const clean={...process.env}; for(const k of Object.keys(clean)) if(k.startsWith("NEXT_PUBLIC_")) delete clean[k];
 const read=(env:Record<string,string>)=>JSON.parse(execFileSync(process.execPath,["--import","tsx","-e",`const {NETWORKS,LIVE_NETWORKS}=require('./app/src/config/contracts.ts'); console.log(JSON.stringify({NETWORKS,live:LIVE_NETWORKS.map(n=>n.key)},(_,v)=>typeof v==='bigint'?v.toString():v))`],{env:{...clean,...env},encoding:"utf8"}));
 const mock="0x3333333333333333333333333333333333333333";
 const both=read({NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS:addr1,NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS:addr2,NEXT_PUBLIC_SEPOLIA_DEPLOY_BLOCK:"9000000",NEXT_PUBLIC_SEPOLIA_DEMO_MANDATE_ID:"5",NEXT_PUBLIC_SEPOLIA_RPC_URL:"https://rpc.example/sepolia"});
 assert.deepEqual(both.live,["testnet","sepolia"]);
 assert.equal(both.NETWORKS.sepolia.mandate.toLowerCase(),addr2); assert.equal(both.NETWORKS.sepolia.deployBlock,"9000000"); assert.equal(both.NETWORKS.sepolia.demoMandateId,"5"); assert.equal(both.NETWORKS.sepolia.rpcUrl,"https://rpc.example/sepolia");
 assert.equal(both.NETWORKS.testnet.mandate.toLowerCase(),addr1); assert.equal(both.NETWORKS.sepolia.tokens.EXTRA.address,CIRCLE_SEPOLIA_USDC);
 const custom=read({NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS:addr2,NEXT_PUBLIC_SEPOLIA_TOKEN_ADDRESS:mock,NEXT_PUBLIC_SEPOLIA_TOKEN_SYMBOL:"mUSD"});
 assert.equal(custom.NETWORKS.sepolia.tokens.EXTRA.address.toLowerCase(),mock); assert.equal(custom.NETWORKS.sepolia.tokens.EXTRA.symbol,"mUSD");
 assert.ok(read({NEXT_PUBLIC_SEPOLIA_TOKEN_ADDRESS:"bad"}).NETWORKS.sepolia.extraTokenError);
 assert.equal(read({NEXT_PUBLIC_TESTNET_TOKEN_ADDRESS:mock,NEXT_PUBLIC_TESTNET_TOKEN_SYMBOL:"tUSD"}).NETWORKS.sepolia.tokens.EXTRA.address,CIRCLE_SEPOLIA_USDC);
 assert.throws(()=>read({NEXT_PUBLIC_CHAIN_ID:"11155111"}),/must be 177 or 133/);
});
test("home redirects choose only configured test networks and never carry mandate IDs",()=>{
 const sources=(env:Record<string,string>)=>redirects(env).map((r:any)=>r.destination);
 assert.deepEqual(sources({NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS:addr2}),["/sepolia","/sepolia/console"]);
 assert.deepEqual(sources({NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS:addr1,NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS:addr2}),["/testnet","/testnet/console"]);
 assert.deepEqual(sources({NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS:addr1,NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS:addr2,NEXT_PUBLIC_DEFAULT_NETWORK:"sepolia"}),["/sepolia","/sepolia/console"]);
 assert.deepEqual(sources({NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS:addr1,NEXT_PUBLIC_DEFAULT_NETWORK:"sepolia"}),["/testnet","/testnet/console"]);
 assert.deepEqual(redirects({NEXT_PUBLIC_MANDATE_ADDRESS:addr1,NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS:addr2}),[]);
 assert.deepEqual(redirects({NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS:addr2})[1].missing,[{type:"query",key:"m"}]);
});
test("Sepolia relayer never borrows another chain's key or allowlist",async()=>{
 const names=["NEXT_PUBLIC_CHAIN_ID","RELAYER_PRIVATE_KEY","RELAY_MANDATE_IDS","SEPOLIA_RELAYER_PRIVATE_KEY","SEPOLIA_RELAY_MANDATE_IDS","TESTNET_RELAYER_PRIVATE_KEY"];
 const original={...process.env};
 try {
  names.forEach(k=>delete process.env[k]); process.env.RELAYER_PRIVATE_KEY=key; process.env.RELAY_MANDATE_IDS="1";
  let relay=relayHandlers({...NETWORKS.sepolia,mandate:addr2});
  assert.equal((await (await relay.GET()).json()).enabled,false);
  assert.equal((await relay.POST(new Request("http://example/",{method:"POST",body:"{}"}))).status,503);
  process.env.SEPOLIA_RELAYER_PRIVATE_KEY="0x"+"2".repeat(64); process.env.SEPOLIA_RELAY_MANDATE_IDS="3, 4";
  relay=relayHandlers({...NETWORKS.sepolia,mandate:addr2});
  const status=await (await relay.GET()).json();
  assert.equal(status.enabled,true); assert.equal(status.chainId,11155111); assert.equal(status.mandateContract,addr2); assert.deepEqual(status.mandateIds,["3","4"]);
  const main=await (await relayHandlers({...NETWORKS.mainnet,mandate:addr1}).GET()).json();
  assert.deepEqual(main.mandateIds,["1"]); assert.notEqual(main.relayer,status.relayer);
 } finally { for(const k of names) {if(original[k]===undefined) delete process.env[k]; else process.env[k]=original[k];} }
});
