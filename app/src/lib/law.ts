import { formatUnits } from "viem";
import { REASON_CODES } from "@lex/sdk";

export interface RulesLike {
  perTxCap: bigint;
  rollingWindowCap: bigint;
  rollingWindowDuration: bigint;
  perCounterpartyCap: bigint;
  perCategoryCap: bigint;
  cooldownSeconds: bigint;
  activeWindowStart: bigint;
  activeWindowEnd: bigint;
  minCounterpartyTier: bigint;
  absoluteCeiling: bigint;
  exceptionMode: number | bigint;
  exceptionApprovalThreshold: number | bigint;
  exceptionTimeDelay: bigint;
  timelockForRuleChange: bigint;
}
export interface LawContext {
  rules: RulesLike;
  symbol: string;
  guardian?: `0x${string}`;
  heartbeatMaxSilence?: bigint;
  allowlist?: { enabled: boolean; addresses: `0x${string}`[] };
  denylist?: `0x${string}`[];
  agentCaps?: { address: `0x${string}`; cap: bigint }[];
  envelopes?: { label: string; budget: bigint }[];
}
export interface Clause {
  n: number;
  title: string;
  text: (c: LawContext) => string;
}
export const fmtAmount = (v: bigint, decimals = 6) => {
  const [whole, frac = ""] = formatUnits(v, decimals).split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${frac.padEnd(2, "0")}`;
};
export const shortHex = (h: string) =>
  h.length > 14 ? `${h.slice(0, 6)}…${h.slice(-4)}` : h;
export const tokenSymbol = (
  token: string | undefined,
  tokens: { USDC_E?: string; USDT?: string; EXTRA?: {address: string; symbol: string} },
) =>
  !token
    ? ""
    : tokens.USDC_E && token.toLowerCase() === tokens.USDC_E.toLowerCase()
      ? "USDC.e"
      : tokens.USDT && token.toLowerCase() === tokens.USDT.toLowerCase()
        ? "USDT"
        : tokens.EXTRA && token.toLowerCase() === tokens.EXTRA.address.toLowerCase()
          ? tokens.EXTRA.symbol
          : "tokens";
const count = (n: bigint, unit: string) => `${n} ${unit}${n === 1n ? "" : "s"}`;
const span = (s: bigint) =>
  s % 86400n === 0n && s >= 172800n
    ? count(s / 86400n, "day")
    : s % 3600n === 0n && s >= 3600n
      ? count(s / 3600n, "hour")
      : count(s, "second");
const clock = (s: bigint) =>
  `${String(s / 3600n).padStart(2, "0")}:${String((s % 3600n) / 60n).padStart(2, "0")}:${String(s % 60n).padStart(2, "0")}`;
const amt = (n: bigint, symbol: string) => `${fmtAmount(n)} ${symbol}`;
const windowOf = (r: RulesLike) => span(r.rollingWindowDuration || 86400n);
export const CLAUSES: Clause[] = [
  {
    n: 1,
    title: "Per payment",
    text: ({ rules: r, symbol: s }) =>
      r.perTxCap
        ? `No more than ${amt(r.perTxCap, s)} in one payment.`
        : "No per-payment cap.",
  },
  {
    n: 2,
    title: "Rolling window",
    text: ({ rules: r, symbol: s }) =>
      r.rollingWindowCap
        ? `No more than ${amt(r.rollingWindowCap, s)} per ${windowOf(r)} window. The window resets after it expires; it is not a sliding total.`
        : "No rolling-window cap.",
  },
  {
    n: 3,
    title: "Per counterparty",
    text: ({ rules: r, symbol: s }) =>
      r.perCounterpartyCap
        ? `No more than ${amt(r.perCounterpartyCap, s)} per counterparty per ${windowOf(r)} window.`
        : "No per-counterparty cap.",
  },
  {
    n: 4,
    title: "Per category",
    text: ({ rules: r, symbol: s }) =>
      r.perCategoryCap
        ? `No more than ${amt(r.perCategoryCap, s)} per category per ${windowOf(r)} window.`
        : "No per-category cap.",
  },
  {
    n: 5,
    title: "Absolute ceiling",
    text: ({ rules: r, symbol: s }) =>
      r.absoluteCeiling
        ? `No payment above ${amt(r.absoluteCeiling, s)}, including exceptions.`
        : "No absolute ceiling.",
  },
  {
    n: 6,
    title: "Cooldown",
    text: ({ rules: r }) =>
      r.cooldownSeconds
        ? `At least ${span(r.cooldownSeconds)} between payments.`
        : "No cooldown.",
  },
  {
    n: 7,
    title: "Active hours",
    text: ({ rules: r }) =>
      r.activeWindowStart || r.activeWindowEnd
        ? `Payments between ${clock(r.activeWindowStart)} and ${clock(r.activeWindowEnd)} UTC.`
        : "Any time of day.",
  },
  {
    n: 8,
    title: "Counterparty tier",
    text: ({ rules: r }) =>
      r.minCounterpartyTier
        ? `Counterparty tier ${r.minCounterpartyTier} or higher.`
        : "No minimum counterparty tier.",
  },
  {
    n: 9,
    title: "Allowlist",
    text: ({ allowlist: a }) =>
      !a
        ? "Allowlist data unavailable."
        : !a.enabled
          ? "Allowlist not enabled."
          : a.addresses.length
            ? `Listed addresses only: ${a.addresses.map(shortHex).join(", ")}.`
            : "Allowlist enabled; no addresses listed.",
  },
  {
    n: 10,
    title: "Denylist",
    text: ({ denylist: d }) =>
      !d
        ? "Denylist data unavailable."
        : d.length
          ? `Never pay ${d.map(shortHex).join(", ")}.`
          : "No addresses barred.",
  },
  {
    n: 11,
    title: "Agent sub-caps",
    text: ({ agentCaps: a, symbol: s }) =>
      !a
        ? "Agent data unavailable."
        : a.some((x) => x.cap > 0n)
          ? a
              .filter((x) => x.cap > 0n)
              .map((x) => `${shortHex(x.address)}: ${amt(x.cap, s)} per window`)
              .join("; ") + "."
          : "No sub-caps on discovered agents.",
  },
  {
    n: 12,
    title: "Category envelopes",
    text: ({ envelopes: e, symbol: s }) =>
      !e
        ? "Envelope data unavailable."
        : e.length
          ? e.map((x) => `${x.label}: ${amt(x.budget, s)} total`).join("; ") +
            "."
          : "No category envelopes discovered.",
  },
  {
    n: 13,
    title: "Heartbeat",
    text: ({ heartbeatMaxSilence: h }) =>
      h === undefined
        ? "Heartbeat data unavailable."
        : h
          ? `Agents must check in at least every ${span(h)}.`
          : "Heartbeat is off.",
  },
  {
    n: 14,
    title: "Exceptions",
    text: ({ rules: r }) => {
      if (Number(r.exceptionMode) === 0) return "Hard law: no exceptions.";
      const t = Number(r.exceptionApprovalThreshold),
        delay = r.exceptionTimeDelay;
      const paths = [
        t > 0 ? count(BigInt(t), "approval") : "",
        delay > 0n ? `one approval plus ${span(delay)}` : "",
      ].filter(Boolean);
      return `Governed: ${paths.length ? paths.join(" or ") : "owner approval"} may execute an eligible exception. Paused status, denylist, ceiling, agent binding, sub-cap, envelope, heartbeat and balance are rechecked.`;
    },
  },
  {
    n: 15,
    title: "Pause",
    text: ({ guardian: g, heartbeatMaxSilence: h }) =>
      h === undefined
        ? "The owner, approvers and any guardian can pause; only the owner can unpause. Guardian data unavailable."
        : `The owner, approvers${g ? ` and guardian ${shortHex(g)}` : " and any guardian"} can pause. Only the owner can unpause.`,
  },
  {
    n: 16,
    title: "Rule changes",
    text: ({ rules: r }) =>
      r.timelockForRuleChange
        ? `A proposed rule change can be executed after ${span(r.timelockForRuleChange)}. Lists, sub-caps, envelopes and heartbeat are managed separately.`
        : "Rules can be updated without a timelock. Lists, sub-caps, envelopes and heartbeat are managed separately.",
  },
];
const REASONS: Record<number, { section?: number; text: string }> = {
  1: { section: 15, text: "the mandate is paused" },
  2: { section: 1, text: "over the per-payment cap" },
  3: { section: 2, text: "over the rolling-window cap" },
  4: { section: 9, text: "counterparty not allowlisted" },
  5: { section: 10, text: "counterparty denylisted" },
  6: { section: 8, text: "counterparty tier too low" },
  7: { section: 6, text: "cooldown has not elapsed" },
  8: { section: 7, text: "outside active hours" },
  9: { section: 14, text: "a policy exception is required" },
  10: { section: 3, text: "over the counterparty cap" },
  11: { section: 4, text: "over the category cap" },
  12: { section: 5, text: "over the absolute ceiling" },
  13: { text: "agent not bound" },
  14: { text: "insufficient mandate balance" },
  15: { section: 11, text: "over the agent sub-cap" },
  16: { section: 12, text: "over the category envelope" },
  17: { section: 13, text: "agent heartbeat is stale" },
  18: { text: "signed intent expired" },
  19: { text: "signed intent already used" },
};
export function reason(code: number) {
  return {
    ...(REASONS[code] ?? { text: "unknown reason" }),
    code: REASON_CODES[code] ?? `CODE_${code}`,
  };
}
export function citation(code: number) {
  const r = reason(code);
  return r.section ? `Rule ${r.section}: ${r.text}` : r.text;
}
export type DecisionKind = "allow" | "refuse" | "exception" | "unknown";
export const decisionKind = (d: number | bigint): DecisionKind =>
  (["allow", "refuse", "exception"] as const)[Number(d)] ?? "unknown";
export const VERDICT: Record<DecisionKind, string> = {
  allow: "Allowed",
  refuse: "Refused",
  exception: "Paid by exception",
  unknown: "Unknown",
};
