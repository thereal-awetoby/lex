import test from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, keccak256, parseAbiParameters } from "viem";
import { EXAMPLE_RULES, policyHashOf } from "../src/lib/policySeal.ts";
import {
  INITIAL_SIM,
  SIM_ORDER,
  SIM_WALKTHROUGH,
  simReason,
  simSpend,
  simUsed,
  type SimModel,
  type SimPayment,
} from "../src/lib/simulator.ts";

const decision = (m: SimModel, p: SimPayment) =>
  SIM_ORDER.map((n) => simReason(n, p, m)).find((n) => n !== undefined);
test("simulator prioritizes non-overridable checks then heartbeat over ordinary caps", () => {
  const stale = { ...INITIAL_SIM, now: INITIAL_SIM.now + 7200 };
  assert.equal(
    decision(stale, { amount: 300, category: "data", denied: true }),
    5,
  );
  assert.equal(decision(stale, { amount: 300, category: "data" }), 12);
  assert.equal(decision(stale, { amount: 60, category: "compute" }), 16);
  assert.equal(decision(stale, { amount: 150, category: "data" }), 17);
  assert.equal(decision(INITIAL_SIM, { amount: 150, category: "data" }), 2);
});
test("successful simulated spends use budget and windows reset, refusals do not mutate state", () => {
  const payment: SimPayment = { amount: 40, category: "compute" };
  const paid = simSpend(INITIAL_SIM, payment);
  assert.equal(paid.spent, 40);
  assert.equal(paid.envelope, 40);
  assert.equal(decision(paid, payment), 16);
  assert.equal(paid.envelope, 40);
  const expired = {
    ...paid,
    now: paid.windowStart + 86400,
    lastHeartbeat: paid.windowStart + 86400,
  };
  assert.equal(simUsed(expired), 0);
  assert.equal(decision(expired, { amount: 20, category: "data" }), undefined);
  assert.equal(simSpend(expired, { amount: 20, category: "data" }).spent, 20);
  assert.equal(
    simSpend(expired, { amount: 20, category: "data" }).envelope,
    40,
  );
});
test("walkthrough demonstrates every displayed rule in order and ends with recovery", () => {
  assert.deepEqual(SIM_WALKTHROUGH.map(scene => scene.rule), [1, 2, 5, 10, 12, 13, 13]);
  for (const scene of SIM_WALKTHROUGH.slice(0, -1)) {
    const failed = SIM_ORDER.find(n => simReason(n, scene.payment, scene.model) !== undefined);
    assert.equal(failed, scene.rule);
  }
  const recovery = SIM_WALKTHROUGH.at(-1)!;
  assert.equal(decision(recovery.model, recovery.payment), undefined);
});
test("policy seal uses mandate id and full ABI-encoded rules tuple", () => {
  // Independent static tuple encoding: Solidity abi.encode(uint256, Rules).
  const r = EXAMPLE_RULES;
  const params = parseAbiParameters(
    "uint256, (uint256 perTxCap, uint256 rollingWindowCap, uint256 rollingWindowDuration, uint256 perCounterpartyCap, uint256 perCategoryCap, uint256 cooldownSeconds, uint256 activeWindowStart, uint256 activeWindowEnd, uint256 minCounterpartyTier, uint256 absoluteCeiling, uint8 exceptionMode, uint8 preferredRail, uint8 exceptionApprovalThreshold, uint256 exceptionTimeDelay, uint256 timelockForRuleChange)",
  );
  const expected = keccak256(encodeAbiParameters(params, [42n, r] as any));
  assert.equal(policyHashOf(42n, r), expected);
  assert.notEqual(policyHashOf(42n, r), policyHashOf(43n, r));
  assert.notEqual(
    policyHashOf(42n, r),
    policyHashOf(42n, { ...r, perTxCap: r.perTxCap + 1n }),
  );
});
