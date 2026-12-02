import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e-sepolia",
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:3101",
    browserName: "chromium",
    launchOptions: { executablePath: process.env.LEX_E2E_CHROMIUM_PATH || undefined, args: ["--no-sandbox"] },
  },
  webServer: {
    command: "NEXT_PUBLIC_MANDATE_ADDRESS=0x1111111111111111111111111111111111111111 NEXT_PUBLIC_TESTNET_MANDATE_ADDRESS=0x2222222222222222222222222222222222222222 NEXT_PUBLIC_SEPOLIA_MANDATE_ADDRESS=0x3333333333333333333333333333333333333333 npm run dev -- --hostname 0.0.0.0 --port 3101",
    url: "http://127.0.0.1:3101/sepolia",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
