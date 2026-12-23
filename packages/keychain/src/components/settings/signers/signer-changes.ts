import { SIGNUP_ENABLED } from "@/components/connect/create/signup";

// Adding and removing signers. The Cartridge API records an owner change
// (addOwner, removeOwner) only where `--controller_login_signer_changes` is
// on. Without it the change would land on-chain, paid for by the user, then
// fail to be recorded, so sign-in would never offer the new signer: release
// this as `true` only against an API that serves both mutations.
//
// The sunset rescue depends on it: an account whose only signers are social
// or SMS adds a passkey or a wallet here.
export const SIGNER_CHANGES_ENABLED = true;

export const SIGNER_CHANGES_DISABLED_MESSAGE =
  "Adding and removing signers is temporarily disabled.";

// Google, Discord and SMS signers live in a Turnkey sub-organisation. Adding
// one creates it, which the API does not do while signups are off, and it
// refuses to record a new SMS signer.
export const TURNKEY_SIGNERS_ADDABLE = SIGNUP_ENABLED;
