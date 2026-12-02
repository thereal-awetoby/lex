import test from "node:test";
import assert from "node:assert/strict";
import {
  CLAUSES,
  citation,
  decisionKind,
  fmtAmount,
  reason,
} from "../src/lib/law.ts";

const rules = {
  perTxCap: 1000000n,
  rollingWindowCap: 5000000n,
  rollingWindowDuration: 86400n,
  perCounterpartyCap: 0n,
  perCategoryCap: 0n,
  cooldownSeconds: 0n,
  activeWindowStart: 0n,
  activeWindowEnd: 0n,
  minCounterpartyTier: 0n,
  absoluteCeiling: 2000000n,
  exceptionMode: 1,
  exceptionApprovalThreshold: 2,
  exceptionTimeDelay: 3600n,
  timelockForRuleChange: 3600n,
};
const context = { rules, symbol: "USDC.e" };
test("clauses cite stable reason sections and unknown codes stay unknown", () => {
  assert.equal(CLAUSES.length, 16);
  assert.equal(reason(2).section, 1);
  assert.equal(citation(5), "Rule 10: counterparty denylisted");
  assert.equal(reason(123).code, "CODE_123");
  assert.equal(decisionKind(123), "unknown");
});
test("unavailable lists are not reported as empty or disabled", () => {
  assert.match(CLAUSES[8].text(context), /unavailable/);
  assert.match(CLAUSES[9].text(context), /unavailable/);
  assert.match(
    CLAUSES[8].text({
      ...context,
      allowlist: { enabled: true, addresses: [] },
    }),
    /enabled; no addresses/,
  );
});
test("governed exceptions show threshold and delay as alternatives", () => {
  assert.match(
    CLAUSES[13].text(context),
    /2 approvals or one approval plus 1 hour/,
  );
  assert.match(CLAUSES[15].text(context), /executed after/);
  assert.equal(fmtAmount(123456789n), "123.456789");
});
test("window and approval text describes the contract rather than a sliding window",()=>{
 assert.match(CLAUSES[1].text(context), /24 hours window.*not a sliding total/);
 assert.match(CLAUSES[13].text({...context,rules:{...rules,exceptionApprovalThreshold:1,exceptionTimeDelay:0n}}), /1 approval may execute/);
});
