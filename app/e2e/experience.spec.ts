import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { MANDATE_ABI } from "@lex/sdk";
import { decodeFunctionData, encodeFunctionResult, encodeEventTopics, encodeAbiParameters, parseAbiItem, parseAbiParameters, zeroAddress } from "viem";

for (const width of [320, 375, 768, 1440]) {
  test(`landing and console work at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height: 740});
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/testnet");
    await page.locator(".sim-head").scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", {name: "Pause walkthrough"})).toBeVisible();
    const board = page.locator(".sim");
    if (width <= 640) await board.getByRole("button", {name: /Example mandate/}).click();
    await expect(board.getByText("Rule 10", {exact:true})).toBeVisible();
    await expect(board).not.toContainText("§");
    const layout = await board.locator(".sim-clause").nth(3).evaluate(row => {
      const label = row.querySelector(".clause-n")!.getBoundingClientRect();
      const text = row.querySelector(".sim-clause-text")!.getBoundingClientRect();
      return {labelRight:label.right, labelBottom:label.bottom, textLeft:text.left, textTop:text.top};
    });
    expect(layout.labelRight <= layout.textLeft || layout.labelBottom <= layout.textTop).toBeTruthy();
    await board.getByRole("button", {name: "Pause walkthrough"}).click();
    await expect(board.getByRole("button", {name: "Resume walkthrough"})).toBeVisible();
    await board.getByRole("button", {name: "Start over"}).click();
    await expect(board.locator(".sim-request")).toContainText("1.50 USDT");
    await expect(board.locator(".sim-receipt")).toHaveCount(0);
    await expect(board.getByRole("button", {name: "1.50 data"})).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.goto("/testnet/console");
    await expect(page.getByLabel("Rule 1 Per payment", {exact:true})).toBeVisible();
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

for (const width of [320, 375, 390, 640]) {
  test(`mobile navigation and compact simulation work at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.goto("/testnet");
    const menu = page.locator(".menu-button");
    const nav = page.getByRole("navigation", {name:"Main"});
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await expect(nav).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("link", {name:"Console"})).toBeVisible();
    await expect(nav.getByRole("link", {name:"Source"})).toBeVisible();
    await expect(nav.locator(".mobile-network-context")).toHaveText(/Network\s*Testnet/);
    await nav.getByRole("link", {name:"Console"}).focus();
    await page.keyboard.press("Escape");
    await expect(nav).toBeHidden();
    await expect(menu).toBeFocused();
    const board = page.locator(".sim");
    await board.locator(".sim-head").scrollIntoViewIfNeeded();
    await expect(board.getByRole("button", {name:"Pause walkthrough"})).toBeVisible();
    await expect(board.locator(".sim-mobile-focus")).toContainText("Rule 1");
    const rules = board.getByRole("button", {name:/Example mandate/});
    const receipts = board.getByRole("button", {name:/Simulated receipts/});
    await expect(rules).toHaveAttribute("aria-expanded", "false");
    await expect(board.locator("#sim-rule-list")).toBeHidden();
    await rules.click();
    await expect(board.getByText("Rule 10", {exact:true})).toBeVisible();
    await rules.click();
    await expect(board.locator("#sim-rule-list")).toBeHidden();
    await receipts.click();
    await expect(board.locator("#sim-receipt-content")).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("mobile walkthrough follows the active example without opening the full rule list", async ({page}) => {
  test.setTimeout(30000);
  await page.setViewportSize({width:390, height:844});
  await page.goto("/testnet");
  const board = page.locator(".sim");
  await board.locator(".sim-head").scrollIntoViewIfNeeded();
  await expect(board.locator(".sim-verdict")).toHaveText("Refused", {timeout:10000});
  await expect(board.locator(".sim-mobile-focus")).toContainText("No more than 1.00 USDT");
  await expect(board.locator(".sim-mobile-focus")).toContainText("Rule 2", {timeout:12000});
  await expect(board.locator(".sim-mobile-focus")).toContainText("5.00 USDT");
  await expect(board.locator(".sim-verdict")).toHaveText("Refused", {timeout:10000});
  await expect(board.locator(".sim-cite")).toContainText("Rule 2");
  await board.getByRole("button", {name:"Pause walkthrough"}).click();
  await board.getByRole("button", {name:/Simulated receipts/}).click();
  await expect(board.locator(".sim-receipt")).toHaveCount(2);
  const {violations} = await new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations).toEqual([]);
});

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
  await expect(page.getByRole("button", {name: "Play walkthrough"})).toBeVisible();
  await page.locator(".sim-head").scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", {name: "Pause walkthrough"})).toBeVisible();
});

test("reduced motion leaves playback under the visitor's control", async ({page}) => {
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.goto("/testnet");
  await page.locator(".sim-head").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await expect(page.getByRole("button", {name: "Play walkthrough"})).toBeVisible();
  await expect(page.locator(".sim-receipt")).toHaveCount(0);
  await page.getByRole("button", {name: "Play walkthrough"}).click();
  await expect(page.getByRole("button", {name: "Pause walkthrough"})).toBeVisible();
  await expect(page.locator(".sim-request")).toContainText("1.50 USDT");
  await expect(page.locator(".sim-receipt")).toHaveCount(0);
});

test("walkthrough plays every rule in order, shows recovery, and loops", async ({page}) => {
  test.setTimeout(90000);
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto("/testnet");
  const board = page.locator(".sim");
  await board.locator(".sim-head").scrollIntoViewIfNeeded();
  for (const [index, rule] of [1, 2, 5, 10, 12, 13].entries()) {
    await expect(board.locator(".sim-stage .sim-col-title")).toHaveText(`Example ${index + 1} of 7 · Rule ${rule}`, {timeout:10000});
    await expect(board.locator(".sim-verdict")).toHaveText("Refused", {timeout:8000});
    await expect(board.locator(".sim-cite")).toContainText(`Rule ${rule}:`);
    await expect(board.locator(".sim-clause.is-fail .clause-n")).toHaveText(`Rule ${rule}`);
  }
  await expect(board.locator(".sim-stage .sim-col-title")).toHaveText("Example 7 of 7 · Rule 13", {timeout:10000});
  await expect(board.locator(".sim-verdict")).toHaveText("Allowed", {timeout:8000});
  await expect(board.locator(".sim-receipt")).toHaveCount(3);
  await expect(board.locator(".sim-stage .sim-col-title")).toHaveText("Example 1 of 7 · Rule 1", {timeout:8000});
  await expect(board.locator(".sim-receipt")).toHaveCount(0);
});

test("landing and create form pass automated accessibility checks", async ({page}) => {
  await page.setViewportSize({width: 375, height: 800});
  for (const path of ["/testnet", "/testnet/console"]) {
    await page.goto(path);
    const {violations} = await new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations).toEqual([]);
  }
});

test("receipt details are selectable and keep their highlight", async ({page}) => {
  await page.setViewportSize({width:375,height:800});
  await page.goto("/testnet");
  const verdict = page.getByRole("button", {name:"Verdict", exact:true});
  const code = page.getByRole("button", {name:"Reason code", exact:true});
  await expect(verdict).toHaveAttribute("aria-pressed", "true");
  await code.focus();
  await page.keyboard.press("Enter");
  await expect(code).toHaveAttribute("aria-pressed", "true");
  await expect(verdict).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".anatomy-card")).toHaveClass(/show-code/);
  await expect(page.locator(".part-detail")).toContainText("reason code helps");
  await page.keyboard.press("Tab");
  await expect(page.locator(".anatomy-card")).toHaveClass(/show-code/);
});

for (const width of [320, 375, 390, 640]) {
  test(`receipt controls are balanced and usable at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:800});
    await page.goto("/testnet");
    const controls = page.locator(".parts-controls");
    await controls.scrollIntoViewIfNeeded();
    const buttons = controls.getByRole("button");
    await expect(buttons).toHaveCount(5);
    const boxes = await buttons.evaluateAll(nodes => nodes.map(node => {
      const el = node as HTMLElement;
      const rect = el.getBoundingClientRect();
      return {left:rect.left, right:rect.right, top:rect.top, height:rect.height, width:rect.width, overflow:el.scrollWidth > el.clientWidth};
    }));
    expect(boxes.every(box => box.height >= 44 && !box.overflow)).toBeTruthy();
    expect(boxes[0].top).toBe(boxes[1].top);
    expect(boxes[1].top).toBe(boxes[2].top);
    expect(boxes[3].top).toBe(boxes[4].top);
    expect(boxes[3].top).toBeGreaterThan(boxes[0].top);
    expect(Math.abs(boxes[0].width - boxes[2].width)).toBeLessThan(1);
    expect(Math.abs(boxes[3].width - boxes[4].width)).toBeLessThan(1);
    for (const label of ["Verdict", "Section", "Reason code", "Seal", "Transaction"]) {
      const button = controls.getByRole("button", {name:label, exact:true});
      await button.focus();
      await page.keyboard.press("Enter");
      await expect(button).toHaveAttribute("aria-pressed", "true");
    }
    await expect(page.locator(".anatomy-card")).toHaveClass(/show-tx/);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test("a draft survives switching views and its preview is reachable on mobile", async ({page}) => {
  await page.setViewportSize({width:375,height:800});
  await page.goto("/testnet/console");
  const cap = page.getByLabel("Rule 1 Per payment", {exact:true});
  await cap.fill("3.75");
  await page.getByRole("link", {name:/View rule preview/}).click();
  await expect(page.locator("#mandate-preview")).toContainText("3.75 USDT");
  await page.getByRole("link", {name:/Back to form/}).click();
  await page.getByRole("button", {name:"Open a mandate"}).click();
  await page.getByLabel("Mandate number").fill("42");
  await page.getByRole("button", {name:"New mandate"}).click();
  await expect(cap).toHaveValue("3.75");
  await expect(page.locator("#mandate-preview")).toContainText("3.75 USDT");
  await page.getByRole("button", {name:"Open a mandate"}).click();
  await expect(page.getByLabel("Mandate number")).toHaveValue("42");
});

test("keyboard users can skip navigation and sliders expose real values", async ({page}) => {
  await page.goto("/testnet");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", {name:"Skip to main content"});
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  const slider = page.locator("#rs-per-tx");
  await expect(slider).toHaveAttribute("aria-valuetext", "1.00 USDT");
  await slider.fill("40");
  await expect(slider).toHaveAttribute("aria-valuetext", "0.80 USDT");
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
  test.setTimeout(90_000);
  const owner = "0x1234567890123456789012345678901234567890" as const;
  const rules = {perTxCap:1000000n,rollingWindowCap:5000000n,rollingWindowDuration:86400n,perCounterpartyCap:0n,perCategoryCap:0n,cooldownSeconds:0n,activeWindowStart:0n,activeWindowEnd:0n,minCounterpartyTier:0n,absoluteCeiling:2000000n,exceptionMode:1,preferredRail:0,exceptionApprovalThreshold:1,exceptionTimeDelay:3600n,timelockForRuleChange:0n};
  let reads = 0;
  const event = parseAbiItem("event SpendDecision(uint256 indexed mandateId, uint256 indexed receiptId, uint8 decision, uint16 reasonCode, uint256 amount, address counterparty, bytes32 category)");
  const topics = encodeEventTopics({abi:[event], eventName:"SpendDecision", args:{mandateId:1n,receiptId:2n}});
  const exceptionEvent = parseAbiItem("event ExceptionRequested(uint256 indexed mandateId, uint256 indexed exceptionId, uint256 amount, address counterparty)");
  const exceptionTopics = encodeEventTopics({abi:[exceptionEvent],eventName:"ExceptionRequested",args:{mandateId:1n,exceptionId:3n}});
  const exceptionLog = {address:"0x1111111111111111111111111111111111111111", topics:exceptionTopics, data:encodeAbiParameters(parseAbiParameters("uint256,address"),[1500000n,owner]), blockNumber:"0x10", blockHash:`0x${"22".repeat(32)}`, transactionHash:`0x${"11".repeat(32)}`, transactionIndex:"0x0", logIndex:"0x1", removed:false};
  const spendLog = {address:"0x1111111111111111111111111111111111111111", topics, data:encodeAbiParameters(parseAbiParameters("uint8,uint16,uint256,address,bytes32"),[1,2,1500000n,owner,`0x${"00".repeat(32)}`]), blockNumber:"0x10", blockHash:`0x${"22".repeat(32)}`, transactionHash:`0x${"11".repeat(32)}`, transactionIndex:"0x0", logIndex:"0x0", removed:false};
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
      else if (item.method === "eth_getLogs") result = item.params[0].topics?.[0] === topics[0] ? [spendLog] : item.params[0].topics?.[0] === exceptionTopics[0] ? [exceptionLog] : [];
      else if (item.method === "eth_getBlockByNumber") result = {number:"0x10",timestamp:"0x6553f100",hash:`0x${"11".repeat(32)}`,parentHash:`0x${"22".repeat(32)}`,transactions:[],gasLimit:"0x1000000",gasUsed:"0x0",baseFeePerGas:"0x1"};
      else if (item.method === "eth_call") {
        try {
          const {functionName} = decodeFunctionData({abi:MANDATE_ABI,data:item.params[0].data});
          if (functionName === "getMandate") {
            reads++;
            result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[reads === 1 ? zeroAddress : owner,false,"0x372325443233fEbaC1F6998aC750276468c83CC6",2500000n,`0x${"11".repeat(32)}`,rules]});
          } else if (functionName === "getException") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:{exceptionId:3n,mandateId:1n,amount:1500000n,counterparty:owner,category:`0x${"00".repeat(32)}`,reason:"Need a larger payment",createdAt:1700000000n,approvalCount:1n,resolved:false,approved:false,agent:owner}});
          else if (functionName === "getPendingRuleChange") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:[false,0n,rules]});
          else if (functionName === "guardian") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:zeroAddress});
          else if (functionName === "heartbeatMaxSilence") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:0n});
          else if (functionName === "approvers" || functionName === "isAgentBound") result = encodeFunctionResult({abi:MANDATE_ABI,functionName,result:false});
        } catch { /* Unused contract reads fail closed. */ }
      }
      return {jsonrpc:"2.0",id:item.id,result};
    };
    await route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":"*"},body:JSON.stringify(Array.isArray(request) ? request.map(reply) : reply(request))});
  });
  await page.setViewportSize({width:320,height:800});
  await page.goto("/testnet/console");
  await page.getByRole("button", {name:"Connect wallet"}).click();
  await expect(page.getByRole("button", {name:/0x1234/})).toBeVisible();
  await page.getByRole("button", {name:"Open a mandate"}).click();
  await page.getByLabel("Mandate number").fill("1");
  await page.getByRole("button", {name:"Open",exact:true}).click();
  await expect(page.getByText("Couldn’t read mandate 1.", {exact:false})).toBeVisible();
  await page.getByRole("button", {name:"Open",exact:true}).click();
  await expect(page.getByRole("heading", {name:"Mandate 1",exact:true})).toBeVisible();
  await page.getByRole("button", {name:"Activity",exact:true}).click();
  const entry = page.locator(".docket-row");
  await expect(entry).toContainText("Receipt");
  await expect(entry).toContainText("1.50 USDT");
  await expect(entry).toContainText("Transaction");
  await expect(entry.getByRole("link", {name:"Open receipt 2"})).toBeVisible();
  await page.getByRole("button", {name:"Withdraw",exact:true}).click();
  await page.getByLabel(/Withdrawal amount/).fill("0.0000001");
  await page.getByRole("button", {name:"Withdraw",exact:true}).last().click();
  await expect(page.getByText("Enter an amount with at most 6 decimal places.")).toBeVisible();
  await page.getByRole("button", {name:"Relay",exact:true}).click();
  await expect(page.getByRole("heading", {name:"Pay through the relayer"})).toBeVisible();
  const navigation = page.getByRole("navigation", {name:"Mandate sections"});
  for (const name of ["Overview", "Activity", "Agents", "Limits", "Fund", "Withdraw", "Exceptions", "Escrow", "Relay"]) {
    const bounds = await navigation.getByRole("button", {name, exact:true}).boundingBox();
    expect(bounds && bounds.x >= 0 && bounds.x + bounds.width <= 320, `${name} is visible without horizontal scrolling`).toBeTruthy();
    await navigation.getByRole("button", {name, exact:true}).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const {violations} = await new AxeBuilder({page}).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations, `Accessibility in ${name}`).toEqual([]);
  }
  await navigation.getByRole("button", {name:"Exceptions",exact:true}).click();
  await expect(page.getByText("Waiting for the observed chain time", {exact:false})).toBeVisible();
  await expect(page.getByRole("button", {name:"Execute",exact:true})).toHaveCount(0);
  await navigation.getByRole("button", {name:"Agents",exact:true}).click();
  await page.getByRole("button", {name:"Bind",exact:true}).click();
  await expect(page.getByRole("alert").filter({hasText:"valid agent address to bind"})).toBeVisible();
  await page.getByRole("button", {name:"Open another"}).click();
  await expect(page.getByLabel("Mandate number")).toHaveValue("");
  await expect(page.getByLabel("Mandate number")).toBeFocused();
});

test("an unconfigured mainnet links to the configured testnet", async ({page}) => {
  await page.goto("/console?m=1");
  await expect(page.getByRole("heading", {name:"Mainnet is not configured"})).toBeVisible();
  await page.getByRole("link", {name:"Go to Testnet"}).click();
  await expect(page).toHaveURL(/\/testnet\/console$/);
});
