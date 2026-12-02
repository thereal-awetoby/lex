import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { MANDATE_ABI } from "@lex/sdk";
import { decodeFunctionData, encodeFunctionResult, zeroAddress } from "viem";

for (const width of [320, 375, 768, 1440]) {
  test(`landing and console work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height: 740});
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/testnet");
    await page.locator(".sim-head").scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", {name: "Stop walkthrough"})).toBeVisible();
    const board = page.locator(".sim");
    await board.getByRole("button", {name: "1.50 data"}).click();
    await expect(board.locator(".sim-verdict")).toHaveText("Refused");
    await expect(board.getByRole("button", {name: "Replay walkthrough"})).toBeVisible();
    await board.getByRole("button", {name: "Start over"}).click();
    await expect(board.locator(".sim-request")).toContainText("Choose a payment");
    await expect(board.locator(".sim-receipt")).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.goto("/testnet/console");
    await page.getByRole("button", {name: "Open a mandate"}).click();
    await page.getByRole("button", {name: "Open", exact: true}).click();
    await expect(page.locator("#open-mandate-error")).toContainText("Enter a valid mandate number");
    await page.getByRole("button", {name: "New mandate"}).click();
    const duration = page.getByLabel("Window length", {exact: true});
    await expect(duration).toHaveValue("24");
    await page.getByLabel("Window length unit").selectOption("86400");
    await expect(duration).toHaveValue("1");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(errors).toEqual([]);
  });
}

test("the automatic walkthrough waits until its header is visible", async ({page}) => {
  await page.setViewportSize({width: 375, height: 500});
  await page.emulateMedia({reducedMotion: "no-preference"});
  await page.goto("/testnet");
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const head = document.querySelector(".sim-head")!.getBoundingClientRect();
    window.scrollTo(0, window.scrollY + head.top - window.innerHeight + 10);
  });
  await page.waitForTimeout(800);
  await expect(page.getByRole("button", {name: "Replay walkthrough"})).toBeVisible();
  await page.locator(".sim-head").scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", {name: "Stop walkthrough"})).toBeVisible();
});

test("reduced motion leaves playback under the visitor's control", async ({page}) => {
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("/testnet");
  await page.locator(".sim-head").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await expect(page.getByRole("button", {name: "Replay walkthrough"})).toBeVisible();
  await expect(page.locator(".sim-receipt")).toHaveCount(0);
  await page.getByRole("button", {name: "Replay walkthrough"}).click();
  await expect(page.locator(".sim-receipt")).toHaveCount(3);
});

test("landing and create form pass automated accessibility checks", async ({page}) => {
  await page.setViewportSize({width: 375, height: 800});
  for (const path of ["/testnet", "/testnet/console"]) {
    await page.goto(path);
    const {violations} = await new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations).toEqual([]);
  }
});

test("receipt explanations remain highlighted while the button has focus", async ({page}) => {
  await page.goto("/testnet");
  const control = page.getByRole("button", {name: "Highlight the verdict on the receipt"});
  await control.scrollIntoViewIfNeeded();
  await control.focus();
  await expect(page.locator(".anatomy-card")).toHaveClass(/show-verdict/);
  await page.mouse.move(0, 0);
  await expect(page.locator(".anatomy-card")).toHaveClass(/show-verdict/);
  await page.keyboard.press("Tab");
  await expect(page.locator(".anatomy-card")).not.toHaveClass(/show-verdict/);
});

test("a missing wallet gives a dismissible error and returns focus", async ({page}) => {
  await page.goto("/testnet/console");
  const connect = page.getByRole("button", {name: "Connect wallet"});
  await connect.click();
  await expect(page.locator("#wallet-pop")).toBeVisible();
  await expect(page.locator("#wallet-pop")).toContainText(/wallet/i);
  await page.keyboard.press("Escape");
  await expect(page.locator("#wallet-pop")).toHaveCount(0);
  await expect(connect).toBeFocused();
});


test("owner can retry a mandate read and navigate the management sections", async ({page}) => {
  const owner = "0x1234567890123456789012345678901234567890" as const;
  const rules = {perTxCap:1000000n,rollingWindowCap:5000000n,rollingWindowDuration:86400n,perCounterpartyCap:0n,perCategoryCap:0n,cooldownSeconds:0n,activeWindowStart:0n,activeWindowEnd:0n,minCounterpartyTier:0n,absoluteCeiling:2000000n,exceptionMode:0,preferredRail:0,exceptionApprovalThreshold:0,exceptionTimeDelay:0n,timelockForRuleChange:0n};
  let reads = 0;
  await page.addInitScript((wallet) => {
    const listeners:Record<string, Function[]> = {};
    (window as any).ethereum = {
      isMetaMask:true,
      request: async ({method}:{method:string}) => {
        if (method === "eth_requestAccounts" || method === "eth_accounts") return [wallet];
        if (method === "eth_chainId") return "0x85";
        throw new Error(`Unexpected wallet request: ${method}`);
      },
      on: (name:string, fn:Function) => { (listeners[name] ??= []).push(fn); },
      removeListener: (name:string, fn:Function) => {listeners[name] = (listeners[name] || []).filter(f=>f!==fn);},
    };
  }, owner);
  await page.route("https://testnet.hsk.xyz/**", async route => {
    if (route.request().method() === "OPTIONS") { await route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"*"}}); return; }
    const request = route.request().postDataJSON();
    const reply = (item:any) => {
      let result:any = "0x";
      if (item.method === "eth_chainId") result = "0x85";
      else if (item.method === "eth_blockNumber") result = "0x10";
      else if (item.method === "eth_getLogs") result = [];
      else if (item.method === "eth_getBlockByNumber") result = {number:"0x10",timestamp:"0x6553f100",hash:`0x${"11".repeat(32)}`,parentHash:`0x${"22".repeat(32)}`,transactions:[],gasLimit:"0x1000000",gasUsed:"0x0",baseFeePerGas:"0x1"};
      else if (item.method === "eth_call") {
        try {
          const {functionName} = decodeFunctionData({abi:MANDATE_ABI,data:item.params[0].data});
          if (functionName === "getMandate") {
            reads++;
            result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[reads === 1 ? zeroAddress : owner,false,"0x372325443233fEbaC1F6998aC750276468c83CC6",2500000n,`0x${"11".repeat(32)}`,rules]});
          } else if (functionName === "getPendingRuleChange") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[false,0n,rules]});
          else if (functionName === "guardian") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:zeroAddress});
          else if (functionName === "heartbeatMaxSilence") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:0n});
          else if (functionName === "approvers" || functionName === "isAgentBound") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:false});
        } catch { /* Unused contract reads fail closed. */ }
      }
      return {jsonrpc:"2.0",id:item.id,result};
    };
    await route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(Array.isArray(request) ? request.map(reply) : reply(request))});
  });
  await page.setViewportSize({width:375,height:800});
  await page.goto("/testnet/console");
  await page.getByRole("button", {name:"Connect wallet"}).click();
  await expect(page.getByRole("button", {name:/0x1234/})).toBeVisible();
  await page.getByRole("button", {name:"Open a mandate"}).click();
  await page.getByLabel("Mandate number").fill("1");
  await page.getByRole("button", {name:"Open",exact:true}).click();
  await expect(page.getByText("Couldn’t read mandate 1.", {exact:false})).toBeVisible();
  await page.getByRole("button", {name:"Open",exact:true}).click();
  await expect(page.getByRole("heading", {name:"Mandate 1",exact:true})).toBeVisible();
  await page.getByRole("button", {name:"Withdraw",exact:true}).click();
  await page.getByLabel(/Withdrawal amount/).fill("0.0000001");
  await page.getByRole("button", {name:"Withdraw",exact:true}).last().click();
  await expect(page.getByText("Enter an amount with at most 6 decimal places.")).toBeVisible();
  await page.getByRole("button", {name:"Relay",exact:true}).click();
  await expect(page.getByRole("heading", {name:"Pay through the relayer"})).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
