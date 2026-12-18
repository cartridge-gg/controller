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
