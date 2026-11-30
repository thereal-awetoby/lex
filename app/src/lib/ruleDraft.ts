import { formatUnits, parseUnits } from "viem";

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
    if (!(kind === "amount" ? /^\d+(?:\.\d{1,6})?$/.test(v) : /^\d{1,78}$/.test(v))) { errors.push(`${label}: enter ${kind === "amount" ? "a non-negative amount with at most 6 decimals" : "a non-negative whole number"}.`); continue; }
    try {
      const n = kind === "amount" ? parseUnits(v, 6) : BigInt(v);
      const max = kind === "mode" ? 1n : kind === "rail" ? 2n : kind === "threshold" ? 255n : MAX;
      if (n > max) { errors.push(`${label}: value exceeds ${max}.`); continue; }
      out[key] = kind === "mode" || kind === "rail" || kind === "threshold" ? Number(n) : n;
    } catch { errors.push(`${label}: invalid value.`); }
  }
  return {rules: errors.length ? undefined : out as RuleValues, errors};
}
export function ruleChanges(before: RuleValues, after: RuleValues) {
  return RULE_FIELDS.filter(([k]) => BigInt(before[k]) !== BigInt(after[k])).map(([key,label,kind]) => ({key,label,from: kind === "amount" ? formatUnits(BigInt(before[key]), 6) : before[key].toString(), to: kind === "amount" ? formatUnits(BigInt(after[key]), 6) : after[key].toString()}));
}
