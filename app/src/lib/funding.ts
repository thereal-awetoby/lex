import { parseUnits, type Hex } from "viem";

/** Ensure approval is mined successfully before submitting funding. */
export async function fundInOrder(input: {
  amount: string;
  approve: (amount: bigint) => Promise<Hex>;
  fund: (amount: bigint) => Promise<Hex>;
  wait: (hash: Hex) => Promise<{status: "success" | "reverted"}>;
  onStage?: (message: string) => void;
  onSubmitted?: (stage: "approval" | "funding", hash: Hex) => void;
}): Promise<Hex> {
  if (!/^\d+(?:\.\d{1,6})?$/.test(input.amount)) throw new Error("Enter a positive amount with at most 6 decimal places");
  const amount = parseUnits(input.amount, 6);
  if (amount <= 0n) throw new Error("Amount must be greater than zero");
  input.onStage?.("Confirm token approval in your wallet...");
  const approval = await input.approve(amount);
  input.onSubmitted?.("approval", approval);
  input.onStage?.("Waiting for approval confirmation...");
  if ((await input.wait(approval)).status !== "success") throw new Error("Token approval reverted; funding was not submitted");
  input.onStage?.("Confirm mandate funding in your wallet...");
  const funding = await input.fund(amount);
  input.onSubmitted?.("funding", funding);
  input.onStage?.("Waiting for funding confirmation...");
  if ((await input.wait(funding)).status !== "success") throw new Error("Funding transaction reverted");
  return funding;
}
