import test from "node:test";
import assert from "node:assert/strict";
import { getAddress } from "viem";
import { ETH_SEPOLIA, HSK_MAINNET, HSK_TESTNET } from "../../sdk/src/constants.ts";
import { resolveProofToken } from "../proof-token.ts";

test("Sepolia proof token defaults to Circle USDC", () => {
  assert.equal(resolveProofToken(11155111), getAddress(ETH_SEPOLIA.tokens.USDC));
  assert.equal(resolveProofToken(11155111), "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238");
});

test("proof token defaults to mainnet USDT and testnet USDC", () => {
  assert.equal(resolveProofToken(177), getAddress(HSK_MAINNET.tokens.USDT));
  assert.equal(resolveProofToken(133), getAddress(HSK_TESTNET.tokens.USDC_E));
  assert.equal(resolveProofToken(177, ""), getAddress(HSK_MAINNET.tokens.USDT));
});

test("explicit token overrides defaults and is required on local chains", () => {
  assert.equal(resolveProofToken(177, HSK_MAINNET.tokens.USDC_E), getAddress(HSK_MAINNET.tokens.USDC_E));
  assert.equal(resolveProofToken(31337, HSK_TESTNET.tokens.USDT), getAddress(HSK_TESTNET.tokens.USDT));
  assert.throws(() => resolveProofToken(31337), /Set TOKEN_ADDRESS for chain 31337/);
  assert.throws(() => resolveProofToken(177, "not-an-address"));
});
