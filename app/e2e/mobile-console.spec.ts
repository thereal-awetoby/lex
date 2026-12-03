import { expect, test, type Page } from "@playwright/test";

const address = "0x1234567890123456789012345678901234567890";

async function injectWallet(page: Page, chainId: string) {
  await page.addInitScript(({wallet, chain}) => {
    const listeners: Record<string, Function[]> = {};
    (window as any).ethereum = {
      isMetaMask: true,
      request: async ({method}: {method:string}) => {
        if (method === "eth_requestAccounts" || method === "eth_accounts") return [wallet];
        if (method === "eth_chainId") return chain;
        throw new Error(`Unexpected request: ${method}`);
      },
      on: (name:string, fn:Function) => {(listeners[name] ??= []).push(fn);},
      removeListener: (name:string, fn:Function) => {listeners[name] = (listeners[name] || []).filter(f => f !== fn);},
    };
  }, {wallet:address, chain:chainId});
}

for (const width of [320, 375, 390, 640, 768]) {
  for (const chain of ["0x1", "0x85"]) {
    test(`wallet details stay inside the viewport at ${width}px on ${chain === "0x1" ? "another network" : "testnet"}`, async ({page}) => {
      await page.setViewportSize({width, height:800});
      await injectWallet(page, chain);
      await page.goto("/testnet/console");
      await page.getByRole("button", {name:"Connect wallet"}).click();
      const trigger = chain === "0x1" ? page.getByRole("button", {name:"Wallet options"}) : page.locator(".wallet-button.is-on");
      await expect(trigger).toBeVisible();
      await trigger.click();
      const pop = page.locator("#wallet-pop");
      await expect(pop).toBeVisible();
      await expect(pop.getByLabel(address, {exact:false})).toBeVisible();
      for (const control of [pop.getByRole("button", {name:"Copy address"}), pop.getByRole("link", {name:"View on explorer"}), pop.getByRole("button", {name:"Disconnect"})]) {
        await expect(control).toBeVisible();
        const rect = await control.boundingBox();
        expect(rect!.x).toBeGreaterThanOrEqual(0);
        expect(rect!.x + rect!.width).toBeLessThanOrEqual(width + 0.5);
        if (width <= 640) expect(rect!.height).toBeGreaterThanOrEqual(44);
      }
      const bounds = await pop.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 0.5);
      await page.keyboard.press("Escape");
      await expect(pop).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.click();
      await page.getByRole("heading", {name:"New mandate", exact:true}).first().click();
      await expect(pop).toHaveCount(0);
    });
  }
  test(`mandate controls align with their fields at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:800});
    await page.goto("/testnet/console");
    for (const name of ["Rule 7 Active from", "Rule 7 Active until"]) {
      const input = page.getByLabel(name, {exact:true});
      const rect = await input.boundingBox();
      const parent = await input.locator("..").boundingBox();
      expect(rect!.x).toBeGreaterThanOrEqual(parent!.x - 0.5);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(parent!.x + parent!.width + 0.5);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
      expect(rect!.height).toBeGreaterThanOrEqual(44);
      if (width <= 640) expect(parseFloat(await input.evaluate(el => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
      await input.fill("12:34:56");
      await expect(input).toHaveValue("12:34:56");
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

for (const width of [320, 390]) {
  test(`wallet connection errors stay readable at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:800});
    await page.goto("/testnet/console");
    await page.getByRole("button", {name:"Connect wallet"}).click();
    const pop = page.locator("#wallet-pop");
    await expect(pop.getByRole("status")).toContainText(/wallet/i);
    const bounds = await pop.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 0.5);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", {name:"Connect wallet"})).toBeFocused();
  });
}
