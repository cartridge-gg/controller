// Flip to re-enable new controller account creation.
export const SIGNUP_ENABLED = false;

// USD credits deposits close with signups: the inventory's USD row and every
// Deposit button are hidden while this is off.
export const CREDITS_DEPOSIT_ENABLED = SIGNUP_ENABLED;

export const SIGNUP_DISABLED_MESSAGE =
  "New account signups are currently disabled";

// Shown for a username with no Controller while signups are off: most often a
// typo, so it says what was not found rather than that signups are closed.
export const ACCOUNT_NOT_FOUND_MESSAGE =
  "No Controller found with this username";

// The submit button's label for a username with no Controller while signups
// are off.
export const SIGNUP_DISABLED_BUTTON_LABEL = "sign-ups disabled";

// Shown when a Google, Discord or SMS login finds no Turnkey account behind
// it while signups are off. Logging in never creates one: a new, empty
// Turnkey wallet would not be an owner of the Controller anyway.
export const LOGIN_ACCOUNT_NOT_FOUND_MESSAGE =
  "No Controller signer found for this login. Use the same Google, Discord or phone number the account was created with.";

// Shown when the Cartridge API does not serve a login method's endpoints.
export const LOGIN_METHOD_UNAVAILABLE_MESSAGE =
  "This login method is temporarily unavailable. Please try again later or use another signer.";
