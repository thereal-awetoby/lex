import test from "node:test";
import assert from "node:assert/strict";
import { canManagePause } from "../src/lib/pause.ts";

test("owner, approver and guardian may pause, but only owner may unpause", () => {
  for (const [role, expectedPause, expectedUnpause] of [
    [{isOwner: true, isApprover: false, isGuardian: false}, true, true],
    [{isOwner: false, isApprover: true, isGuardian: false}, true, false],
    [{isOwner: false, isApprover: false, isGuardian: true}, true, false],
    [{isOwner: false, isApprover: false, isGuardian: false}, false, false],
  ] as const) {
    assert.equal(canManagePause({...role, paused: false}), expectedPause);
    assert.equal(canManagePause({...role, paused: true}), expectedUnpause);
  }
});
