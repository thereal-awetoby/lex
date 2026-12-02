import test from "node:test";
import assert from "node:assert/strict";
import { fundInOrder } from "../src/lib/funding.ts";
const approveHash = `0x${"1".repeat(64)}` as const;
const fundHash = `0x${"2".repeat(64)}` as const;

test("fund waits for successful approval confirmation", async () => {
  const calls: string[] = [];
  const hash = await fundInOrder({amount: "1.25", approve: async n => {assert.equal(n, 1250000n); calls.push("approve"); return approveHash;},
    fund: async n => {assert.equal(n, 1250000n); calls.push("fund"); return fundHash;},
    wait: async h => {calls.push(`wait:${h}`); return {status: "success"};}});
  assert.equal(hash, fundHash); assert.deepEqual(calls, ["approve", `wait:${approveHash}`, "fund", `wait:${fundHash}`]);
});

test("never funds if approval fails or reverts", async () => {
  for (const approvalFailure of ["reject", "revert"] as const) {
    let funded = false;
    await assert.rejects(fundInOrder({amount: "1", approve: async () => {if (approvalFailure === "reject") throw new Error("rejected"); return approveHash;},
      fund: async () => {funded = true; return fundHash;}, wait: async () => ({status: "reverted"})}));
    assert.equal(funded, false);
  }
});

test("rejects a reverted funding and invalid amounts", async () => {
  await assert.rejects(fundInOrder({amount: "1", approve: async () => approveHash, fund: async () => fundHash,
    wait: async h => ({status: h === approveHash ? "success" : "reverted"})}), /Funding transaction reverted/);
  for (const amount of ["0", "-1", "1e2", "0.0000001", "abc", "9".repeat(80)]) {
    await assert.rejects(fundInOrder({amount, approve: async () => {throw Error("unexpected");}, fund: async () => fundHash,
      wait: async () => ({status: "success"})}), /amount|Amount/);
  }
});

test("exposes submitted hashes even if confirmation times out", async () => {
  const submitted: string[] = [];
  await assert.rejects(fundInOrder({amount: "1", approve: async () => approveHash, fund: async () => fundHash,
    onSubmitted: (stage, hash) => submitted.push(`${stage}:${hash}`),
    wait: async hash => {if (hash === fundHash) throw new Error("RPC timeout"); return {status: "success"};}}), /timeout/);
  assert.deepEqual(submitted, [`approval:${approveHash}`, `funding:${fundHash}`]);
});
