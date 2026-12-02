import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    browserName: "chromium",
    launchOptions: {
      executablePath: process.env.LEX_E2E_CHROMIUM_PATH || undefined,
      args: ["--no-sandbox"],
    },
  },
  webServer: {
    command: "NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS=0x1111111111111111111111111111111111111111 npm run dev -- --hostname 0.0.0.0 --port 3100",
    url: "http://127.0.0.1:3100/testnet",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
