import {parseUnits} from "viem";
/** Parse exactly, never round, and reject values outside uint256. */
export function parseTokenAmount(value:string, allowZero=false):bigint {
 const s=value.trim();
 if(!/^\d+(?:\.\d{1,6})?$/.test(s) || s.length>85) throw new Error("Enter an amount with at most 6 decimal places.");
 const n=parseUnits(s,6);
 if(n>=2n**256n || (!allowZero && n===0n)) throw new Error(allowZero ? "Amount exceeds uint256." : "Amount must be positive and within uint256.");
 return n;
}
