import {expect, test} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const width of [320, 640, 768, 1024, 1440]) {
  test(`Sepolia and network navigation at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:800});
    await page.goto("/sepolia");
    await expect(page.getByRole("heading", {name:/Give an AI agent/})).toBeVisible();
    await expect(page.locator(".landing-lede")).toContainText("Ethereum Sepolia");
    await expect(page.locator(".site-footer")).toContainText("Ethereum Sepolia · Chain 11155111");
    await expect(page.getByRole("link", {name:"Contract", exact:true})).toHaveCount(width <= 640 ? 0 : 1);
    if (width <= 640) await page.getByRole("button", {name:"Menu"}).click();
    const nav=page.getByRole("navigation", {name:"Main"});
    const network=nav.getByRole("group", {name:"Network"});
    for (const label of ["Mainnet","Testnet","Sepolia"]) await expect(network.getByRole("link", {name:label,exact:true})).toBeVisible();
    await expect(network.getByRole("link", {name:"Sepolia"})).toHaveAttribute("aria-current","true");
    await expect(nav.getByRole("link", {name:"Contract"})).toHaveAttribute("href", "https://sepolia.etherscan.io/address/0x3333333333333333333333333333333333333333");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const items = await nav.locator("a:visible").evaluateAll(nodes => nodes.map(n => {const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};}));
    for (let i=0;i<items.length;i++) for(let j=i+1;j<items.length;j++) {
      const a=items[i], b=items[j];
      expect(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top).toBeTruthy();
    }
    if (width === 320) {
      const {violations}=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
      expect(violations).toEqual([]);
    }
    await network.getByRole("link", {name:"Testnet",exact:true}).click();
    await expect(page).toHaveURL(/\/testnet$/);
    await expect(page.locator(".landing-lede")).toContainText("HashKey Chain");
  });
}

test("Sepolia console offers the correct token and its relay remains separate", async ({page}) => {
  await page.route("https://ethereum-sepolia-rpc.publicnode.com/**", async route => {
    const request = route.request().postDataJSON();
    const reply = (r:any) => ({jsonrpc:"2.0",id:r.id,result:r.method === "eth_chainId" ? "0xaa36a7" : `0x${"0".repeat(63)}6`});
    await route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify(Array.isArray(request)?request.map(reply):reply(request))});
  });
  await page.goto("/sepolia/console");
  const token = page.getByLabel("The mandate holds and pays in");
  await expect(token).toHaveValue("0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238");
  await expect(token.locator("option")).toHaveText(["USDC (configured token)"]);
  await expect(page.getByText("Token reports 6 decimals.")).toBeVisible();
  await expect(page.locator("#mandate-preview")).toContainText("USDC");
  const relay = await page.request.get("/sepolia/api/relay");
  expect(relay.ok()).toBeTruthy();
  expect(await relay.json()).toMatchObject({chainId:11155111,enabled:false,mandateContract:"0x3333333333333333333333333333333333333333"});
});

test("Sepolia landing examples use USDC", async ({page}) => {
  await page.goto("/sepolia");
  await page.locator(".sim-head").scrollIntoViewIfNeeded();
  await expect(page.locator(".sim-request")).toContainText("1.50 USDC",{timeout:10000});
  await expect(page.locator(".sim-clauses")).toContainText("1.00 USDC");
  await expect(page.locator(".anatomy-card")).toContainText("1.50 USDC");
});
