import test from "node:test";
import assert from "node:assert/strict";
import {parseTokenAmount} from "../src/lib/tokenAmount.ts";

test("token amounts are exact and not rounded through floating point",()=>{
 assert.equal(parseTokenAmount("0.000001"),1n);
 assert.equal(parseTokenAmount("9007199254740993.123456"),9007199254740993123456n);
 assert.equal(parseTokenAmount("0",true),0n);
 for(const v of ["", "0", "-1", "1e3", "1.0000001", ".1", "1.", (2n**256n).toString()]) assert.throws(()=>parseTokenAmount(v),v);
 assert.throws(()=>parseTokenAmount("-1",true));
});
