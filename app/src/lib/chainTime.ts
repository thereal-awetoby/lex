/** Format a chain timestamp without throwing on out-of-range contract values. */
export function formatChainTime(seconds: bigint): string {
  if (seconds < 0n || seconds > 8_640_000_000_000n) return `chain timestamp ${seconds}`;
  return new Date(Number(seconds) * 1000).toISOString();
}

/** The execution button is only offered once an observed block reaches the delay. */
export function exceptionDelayReady(chainTime: bigint | undefined, createdAt: bigint, delay: bigint): boolean {
  return chainTime !== undefined && delay > 0n && chainTime >= createdAt + delay;
}
