import { formatUnits, parseUnits } from "viem";
import { fmtAmount } from "./law";

/** All fields are retained, including fields the original creation form does not edit. */
export const RULE_FIELDS = [
  ["perTxCap", "Per-payment cap", "amount"], ["rollingWindowCap", "Window cap", "amount"],
  ["rollingWindowDuration", "Window duration (seconds; 0 uses 24h)", "uint"],
  ["perCounterpartyCap", "Per-counterparty cap", "amount"], ["perCategoryCap", "Per-category cap", "amount"],
  ["cooldownSeconds", "Cooldown (seconds)", "uint"], ["activeWindowStart", "Active start (seconds after midnight UTC)", "time"],
  ["activeWindowEnd", "Active end (seconds after midnight UTC)", "time"], ["minCounterpartyTier", "Minimum counterparty tier", "uint"],
  ["absoluteCeiling", "Absolute ceiling", "amount"], ["exceptionMode", "Exception mode (0 hard law, 1 governed)", "mode"],
  ["preferredRail", "Preferred rail (0 HSP, 1 direct, 2 HSP then direct)", "rail"],
  ["exceptionApprovalThreshold", "Approvals required (0–255)", "threshold"], ["exceptionTimeDelay", "Alternative exception delay (seconds)", "uint"],
  ["timelockForRuleChange", "Rule-change timelock (seconds)", "uint"],
] as const;
export type RuleKey = typeof RULE_FIELDS[number][0];
export type RuleValues = Record<RuleKey, bigint | number>;
export type RulesDraft = Record<RuleKey, string>;
const MAX = 2n ** 256n - 1n;
export function draftFromRules(r: RuleValues): RulesDraft {
  return Object.fromEntries(RULE_FIELDS.map(([key,,kind]) => [key, kind === "amount" ? formatUnits(BigInt(r[key]), 6) : r[key].toString()])) as RulesDraft;
}
export function parseDraft(d: RulesDraft): {rules?: RuleValues; errors: string[]} {
  const out: Partial<RuleValues> = {}; const errors: string[] = [];
  for (const [key,label,kind] of RULE_FIELDS) {
    const v = d[key]?.trim() ?? "";
    if (!(kind === "amount" ? v.length <= 85 && /^\d+(?:\.\d{1,6})?$/.test(v) : /^\d{1,78}$/.test(v))) { errors.push(`${label}: enter ${kind === "amount" ? "a non-negative amount with at most 6 decimals" : "a non-negative whole number"}.`); continue; }
    try {
      const n = kind === "amount" ? parseUnits(v, 6) : BigInt(v);
      const max = kind === "mode" ? 1n : kind === "rail" ? 2n : kind === "threshold" ? 255n : MAX;
      if (n > max) { errors.push(`${label}: value exceeds ${max}.`); continue; }
      out[key] = kind === "mode" || kind === "rail" || kind === "threshold" ? Number(n) : n;
    } catch { errors.push(`${label}: invalid value.`); }
  }
  return {rules: errors.length ? undefined : out as RuleValues, errors};
}
export function duration(seconds: bigint): string {
  const [n, unit] = seconds >= 172800n && seconds % 86400n === 0n ? [seconds / 86400n, "day"] as const : seconds > 0n && seconds % 3600n === 0n ? [seconds / 3600n, "hour"] as const : seconds > 0n && seconds % 60n === 0n ? [seconds / 60n, "minute"] as const : [seconds, "second"] as const;
  return `${n} ${unit}${n === 1n ? "" : "s"}`;
}
/** Preserve seconds, and never wrap invalid on-chain values into a valid time. */
export function clock(seconds: bigint): string {
  if (seconds < 0n || seconds > 86399n) return `${seconds} seconds after midnight`;
  const h = seconds / 3600n, m = seconds % 3600n / 60n, s = seconds % 60n;
  return `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}
export function describeActiveWindow(start: bigint | number, end: bigint | number): string {
  const a = BigInt(start), b = BigInt(end);
  return a === 0n && b === 0n ? "Any time (both fields 0)" : `${clock(a)} to ${clock(b)} UTC`;
}
export function fromClock(value: string): string {
  if (value === "") return "0";
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value);
  return m ? String(Number(m[1])*3600+Number(m[2])*60+Number(m[3] || 0)) : value;
}
export function durationSeconds(amount: string, unit: bigint): string {
  if (!/^\d{1,78}$/.test(amount.trim())) return amount;
  return (BigInt(amount.trim()) * unit).toString();
}
export function describeValue(key: RuleKey, value: bigint | number, symbol = ""): string {
  const v = BigInt(value), kind = RULE_FIELDS.find(([k]) => k === key)?.[2];
  if (kind === "amount") return v === 0n ? (key === "absoluteCeiling" ? "No ceiling" : "No limit") : `${fmtAmount(v)}${symbol ? ` ${symbol}` : ""}`;
  if (kind === "mode") return v === 0n ? "Hard law" : v === 1n ? "Governed" : v.toString();
  if (kind === "rail") return ["HSP", "Direct", "HSP, then direct"][Number(v)] ?? v.toString();
  if (kind === "time") return `${clock(v)} UTC`;
  if (key === "rollingWindowDuration") return v === 0n ? "24 hours (default; stored as 0)" : duration(v);
  if (["cooldownSeconds", "exceptionTimeDelay", "timelockForRuleChange"].includes(key)) return v === 0n ? "None" : duration(v);
  return v.toString();
}
export function ruleChanges(before: RuleValues, after: RuleValues, symbol = "") {
  return RULE_FIELDS.filter(([k]) => BigInt(before[k]) !== BigInt(after[k])).map(([key,label,kind]) => ({key,label,from: kind === "amount" ? formatUnits(BigInt(before[key]), 6) : before[key].toString(), to: kind === "amount" ? formatUnits(BigInt(after[key]), 6) : after[key].toString(), fromText: describeValue(key, before[key], symbol), toText: describeValue(key, after[key], symbol)}));
}
