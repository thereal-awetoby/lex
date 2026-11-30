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
