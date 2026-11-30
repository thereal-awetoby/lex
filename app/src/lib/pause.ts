/** Matches Mandate.pause/unpause authorization; the contract remains authoritative. */
export function canManagePause(input: {
  paused: boolean;
  isOwner: boolean;
  isApprover: boolean;
  isGuardian: boolean;
}): boolean {
  return input.paused ? input.isOwner : input.isOwner || input.isApprover || input.isGuardian;
}
