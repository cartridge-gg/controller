// TEMPORARY: adding and removing signers is off.
//
// The restored Cartridge API does not serve the addOwner and removeOwner
// mutations. The owner change would land on-chain, paid for by the user, then
// fail to be recorded, so sign-in would never offer the new signer.
//
// Re-enable for the sunset phase, as soon as the API records owner changes:
// rescuing accounts whose only signers are social or SMS depends on adding a
// passkey or wallet signer here.
export const SIGNER_CHANGES_ENABLED = false;

export const SIGNER_CHANGES_DISABLED_MESSAGE =
  "Adding and removing signers is temporarily disabled.";
