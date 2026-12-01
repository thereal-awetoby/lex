import test from "node:test";
import assert from "node:assert/strict";
import {draftFromRules, parseDraft, ruleChanges} from "../src/lib/ruleDraft.ts";
const rules = {perTxCap:1234567n,rollingWindowCap:2n,rollingWindowDuration:12345n,perCounterpartyCap:3n,perCategoryCap:4n,cooldownSeconds:5n,activeWindowStart:3601n,activeWindowEnd:7261n,minCounterpartyTier:2n,absoluteCeiling:999n,exceptionMode:1,preferredRail:2,exceptionApprovalThreshold:255,exceptionTimeDelay:3600n,timelockForRuleChange:45n};
test("draft round trips without losing seconds, duration, rail, or exact units",()=>{
 const d=draftFromRules(rules); assert.equal(d.activeWindowStart,"3601"); assert.equal(d.perTxCap,"1.234567"); assert.deepEqual(parseDraft(d).rules,rules); assert.deepEqual(ruleChanges(rules,parseDraft(d).rules!),[]);
});
test("rejects precision loss, uint256 overflow and out of range enums",()=>{
 const d=draftFromRules(rules);
 for (const [key,value] of [["perTxCap","0.0000001"],["perTxCap",(2n**256n).toString()],["rollingWindowDuration",(2n**256n).toString()],["exceptionApprovalThreshold","256"],["preferredRail","3"],["exceptionMode","2"],["activeWindowEnd","-1"]] as const) assert.ok(parseDraft({...d,[key]:value}).errors.length,key);
});
test("diff shows exact changed values only",()=>{
 const changes=ruleChanges(rules,{...rules,perTxCap:1234568n,activeWindowStart:3602n});
 assert.deepEqual(changes.map(c=>[c.key,c.from,c.to]),[["perTxCap","1.234567","1.234568"],["activeWindowStart","3601","3602"]]);
});

test("readable changes keep exact amounts, zero defaults and seconds distinct", async()=>{
 const {describeValue, describeActiveWindow, clock, fromClock, duration, durationSeconds} = await import("../src/lib/ruleDraft.ts");
 assert.equal(describeValue("perTxCap", 1n, "USDT"), "0.000001 USDT");
 assert.equal(describeValue("perTxCap", 0n, "USDT"), "No limit");
 const changes = ruleChanges({...rules, rollingWindowDuration:0n}, {...rules, rollingWindowDuration:86400n});
 assert.notEqual(changes[0].fromText, changes[0].toText);
 assert.equal(describeActiveWindow(0n,0n),"Any time (both fields 0)");
 assert.equal(describeActiveWindow(0n,3601n),"00:00:00 to 01:00:01 UTC");
 assert.equal(clock(3601n),"01:00:01");
 assert.equal(fromClock("01:00:01"),"3601");
 assert.equal(fromClock("00:00"),"0");
 assert.equal(fromClock("25:00"),"25:00");
 assert.equal(clock(86400n),"86400 seconds after midnight");
 assert.equal(duration(86400n),"24 hours");
 assert.equal(duration(172800n),"2 days");
 assert.equal(durationSeconds("2",3600n),"7200");
 assert.equal(durationSeconds("1.5",3600n),"1.5");
 assert.ok(parseDraft({...draftFromRules(rules),cooldownSeconds:durationSeconds((2n**256n-1n).toString(),60n)}).errors.length);
});
