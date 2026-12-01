import { encodeAbiParameters, keccak256 } from "viem";
import { MANDATE_ABI } from "@lex/sdk";
import type { RulesLike } from "./law";
export type FullRules = RulesLike & { preferredRail: number | bigint };
const tuple = (MANDATE_ABI as readonly any[]).find(
  (x) => x?.name === "getMandate",
)?.outputs?.[5];
export function policyHashOf(id: bigint, rules: FullRules): `0x${string}` {
  if (!tuple) throw new Error("Missing rules ABI");
  return keccak256(
    encodeAbiParameters(
      [{ type: "uint256" }, tuple] as any,
      [id, rules] as any,
    ),
  );
}
const UNIT = 1_000_000n;
export const EXAMPLE_RULES: FullRules = {
  perTxCap: UNIT,
  rollingWindowCap: 5n * UNIT,
  rollingWindowDuration: 86400n,
  perCounterpartyCap: 0n,
  perCategoryCap: 0n,
  cooldownSeconds: 0n,
  activeWindowStart: 0n,
  activeWindowEnd: 0n,
  minCounterpartyTier: 0n,
  absoluteCeiling: 2n * UNIT,
  exceptionMode: 0,
  preferredRail: 0,
  exceptionApprovalThreshold: 0,
  exceptionTimeDelay: 0n,
  timelockForRuleChange: 0n,
};
export const EXAMPLE_HASH = policyHashOf(0n, EXAMPLE_RULES);
