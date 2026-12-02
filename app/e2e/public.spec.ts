import {expect, test, type Page} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {MANDATE_ABI} from "@lex/sdk";
import {decodeFunctionData, encodeFunctionResult, zeroAddress} from "viem";

const owner = "0x1234567890123456789012345678901234567890" as const;
const token = "0x372325443233fEbaC1F6998aC750276468c83CC6" as const;
const hash = `0x${"11".repeat(32)}` as const;
const zero = `0x${"00".repeat(32)}` as const;
const rules = {perTxCap:1000000n,rollingWindowCap:5000000n,rollingWindowDuration:86400n,perCounterpartyCap:0n,perCategoryCap:0n,cooldownSeconds:0n,activeWindowStart:0n,activeWindowEnd:0n,minCounterpartyTier:0n,absoluteCeiling:2000000n,exceptionMode:0,preferredRail:0,exceptionApprovalThreshold:0,exceptionTimeDelay:0n,timelockForRuleChange:0n};

async function mockRpc(page: Page, waitForLogs?: Promise<void>, failLogs = false) {
  await page.route("https://testnet.hsk.xyz/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"*"}});
      return;
    }
    const request = route.request().postDataJSON();
    const reply = async (item:any) => {
      let result:any = "0x";
      if (item.method === "eth_chainId") result = "0x85";
      else if (item.method === "eth_blockNumber") result = "0x10";
      else if (item.method === "eth_getLogs") {
        if (waitForLogs) await waitForLogs;
        if (failLogs) return {jsonrpc:"2.0", id:item.id, error:{code:-32000,message:"Log service unavailable"}};
        result = [];
      }
      else if (item.method === "eth_getBlockByNumber") result = {number:"0x10",timestamp:"0x6553f100",hash,parentHash:zero,transactions:[],gasLimit:"0x1000000",gasUsed:"0x0",baseFeePerGas:"0x1"};
      else if (item.method === "eth_call") {
        try {
          const {functionName} = decodeFunctionData({abi:MANDATE_ABI,data:item.params[0].data});
          if (functionName === "getMandate") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[owner,false,token,2500000n,hash,rules]});
          else if (functionName === "getReceipt") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:{receiptId:2n,mandateId:1n,policyHash:hash,decision:1,reasonCode:2,amount:1500000n,token,counterparty:owner,category:zero,ref:zero,exceptionId:0n,hspOrderId:zero,txRef:zero,timestamp:8640000000001n,agent:owner}});
          else if (functionName === "canSpend") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[false,2]});
          else if (functionName === "getPendingRuleChange") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[false,0n,rules]});
          else if (functionName === "guardian") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:zeroAddress});
          else if (functionName === "heartbeatMaxSilence") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:0n});
        } catch { /* Unused contract reads fail closed. */ }
      }
      return {jsonrpc:"2.0",id:item.id,result};
    };
    const data = Array.isArray(request) ? await Promise.all(request.map(reply)) : await reply(request);
    await route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(data)});
  });
}

for (const width of [320, 768, 1440]) {
  test(`public mandate remains readable and payment check is cautious at ${width}px`, async ({page}) => {
    await mockRpc(page);
    await page.setViewportSize({width,height:800});
    const errors:string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/testnet/m/1");
    await expect(page.getByRole("heading", {name:"Mandate 1"})).toBeVisible();
    await expect(page.getByText("Results can change before a payment is submitted.", {exact:false})).toBeVisible();
    await page.getByLabel("Amount (USDT)").fill("0");
    await page.getByLabel("To", {exact:true}).fill(owner);
    await expect(page.getByText("Enter a positive amount", {exact:false})).toBeVisible();
    await page.getByLabel("Amount (USDT)").fill("1.5");
    await expect(page.getByText("OVER_TX_CAP")).toBeVisible();
    await expect(page.getByRole("link", {name:"Rule 1",exact:true})).toHaveAttribute("href", "#s1");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const {violations} = await new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("receipt distinguishes pending log lookup from no logs and handles large timestamps", async ({page}) => {
  let release!: () => void;
  const wait = new Promise<void>(resolve => {release = resolve;});
  await mockRpc(page, wait);
  await page.setViewportSize({width:375,height:800});
  const errors:string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/testnet/r/2");
  try {
    await expect(page.getByRole("heading", {name:"Refused"})).toBeVisible();
    await expect(page.getByRole("link", {name:"Rule 1",exact:true})).toHaveAttribute("href", "/testnet/m/1#s1");
    await expect(page.getByText("Looking for the transaction…")).toBeVisible();
    await expect(page.getByText("chain timestamp 8640000000001")).toBeVisible();
    release();
    await expect(page.getByText("Not found in available logs.")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const {violations} = await new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations).toEqual([]);
    expect(errors).toEqual([]);
  } finally { release(); }
});

test("receipt reports an RPC log failure rather than claiming no transaction exists", async ({page}) => {
  await mockRpc(page, undefined, true);
  await page.goto("/testnet/r/2");
  await expect(page.getByRole("heading", {name:"Refused"})).toBeVisible();
  await expect(page.getByText("Transaction lookup unavailable; the RPC log request failed.")).toBeVisible({timeout:15000});
  await expect(page.getByText("Not found in available logs.")).toHaveCount(0);
});

for (const change of ["tab", "view", "account"] as const) {
  test(`funding stops after approval if the ${change} changes`, async ({page}) => {
    let release!: () => void;
    const approvalGate = new Promise<void>(resolve => {release = resolve;});
    const transactionHash = `0x${"ab".repeat(32)}`;
    await page.addInitScript(({wallet, tx}) => {
      const listeners:Record<string, Function[]> = {};
      let current: string = wallet;
      (window as any).__sent = [];
      (window as any).__switchAccount = (next:string) => {
        current = next;
        for (const fn of listeners.accountsChanged || []) fn([next]);
      };
      (window as any).ethereum = {
        isMetaMask:true,
        request: async ({method,params}:{method:string;params:any}) => {
          if (method === "eth_requestAccounts" || method === "eth_accounts") return [current];
          if (method === "eth_chainId") return "0x85";
          if (method === "eth_sendTransaction") { (window as any).__sent.push(params[0]); return tx; }
          throw new Error(`Unexpected wallet request: ${method}`);
        },
        on: (name:string, fn:Function) => {(listeners[name] ??= []).push(fn);},
        removeListener: (name:string, fn:Function) => {listeners[name] = (listeners[name] || []).filter(f=>f!==fn);},
      };
    }, {wallet:owner, tx:transactionHash});
    await page.route("https://testnet.hsk.xyz/**", async route => {
      if (route.request().method() === "OPTIONS") { await route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"*"}}); return; }
      const request = route.request().postDataJSON();
      const reply = async (item:any) => {
        let result:any = "0x";
        if (item.method === "eth_chainId") result = "0x85";
        else if (item.method === "eth_blockNumber") result = "0x10";
        else if (item.method === "eth_getLogs") result = [];
        else if (item.method === "eth_getBlockByNumber") result = {number:"0x10",timestamp:"0x6553f100",hash,parentHash:zero,transactions:[],gasLimit:"0x1000000",gasUsed:"0x0",baseFeePerGas:"0x1"};
        else if (item.method === "eth_getTransactionReceipt") {
          await approvalGate;
          result = {transactionHash, transactionIndex:"0x0", blockHash:hash, blockNumber:"0x10", from:owner, to:token, cumulativeGasUsed:"0x5208",gasUsed:"0x5208",contractAddress:null,logs:[],logsBloom:`0x${"00".repeat(256)}`,status:"0x1",effectiveGasPrice:"0x1",type:"0x0"};
        } else if (item.method === "eth_call") {
          try {
            const {functionName} = decodeFunctionData({abi:MANDATE_ABI,data:item.params[0].data});
            if (functionName === "getMandate") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[owner,false,token,2500000n,hash,rules]});
            else if (functionName === "getPendingRuleChange") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[false,0n,rules]});
            else if (functionName === "guardian") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:zeroAddress});
            else if (functionName === "heartbeatMaxSilence") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:0n});
            else if (functionName === "approvers" || functionName === "isAgentBound") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:false});
          } catch {}
        }
        return {jsonrpc:"2.0",id:item.id,result};
      };
      const response = Array.isArray(request) ? await Promise.all(request.map(reply)) : await reply(request);
      await route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(response)});
    });
    await page.goto("/testnet/console?m=1");
    try {
      await page.getByRole("button", {name:"Connect wallet"}).click();
      await expect(page.getByRole("heading", {name:"Mandate 1",exact:true})).toBeVisible();
      await page.getByRole("button", {name:"Fund",exact:true}).first().click();
      await page.getByLabel("Funding amount in USDT").fill("1");
      await page.getByRole("button", {name:"Fund",exact:true}).last().click();
      await expect(page.getByText("Waiting for approval confirmation...")).toBeVisible();
      await expect.poll(() => page.evaluate(() => (window as any).__sent.length)).toBe(1);
      if (change === "tab") {
        await page.getByRole("button", {name:"Activity",exact:true}).click();
        await page.getByRole("button", {name:"Fund",exact:true}).click();
      } else if (change === "view") {
        await page.getByRole("button", {name:"New mandate"}).click();
        await page.getByRole("button", {name:"Open a mandate"}).click();
      } else {
        await page.evaluate(() => (window as any).__switchAccount("0x9876543210987654321098765432109876543210"));
        await expect(page.getByRole("button", {name:/0x9876/})).toBeVisible();
        await page.evaluate((original) => (window as any).__switchAccount(original), owner);
        await expect(page.getByRole("button", {name:/0x1234/})).toBeVisible();
      }
      release();
      await expect(page.getByRole("alert").filter({hasText:"funding was not submitted"})).toBeVisible({timeout:15000});
      expect(await page.evaluate(() => (window as any).__sent.length)).toBe(1);
    } finally { release(); }
  });
}

for (const width of [320, 768, 1440]) {
  test(`brand mark loads without layout overflow at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:800});
    await page.goto("/testnet");
    const brand = page.locator("header .wordmark");
    await expect(brand).toBeVisible();
    await expect(brand).toHaveAccessibleName(/Lex/);
    const mark = brand.locator("img");
    await expect(mark).toHaveAttribute("alt", "");
    await expect(mark).toHaveAttribute("src", "/brand/lex-mark.svg");
    await expect.poll(() => mark.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const icon = await page.request.get("/icon.svg");
    expect(icon.ok()).toBeTruthy();
    expect(await icon.text()).toContain("M150 0 300 86");
  });
}
