/** Plain English shown on the admin sign-in screens. Codes stay on the server. */
export const ADMIN_MESSAGES = {
  credentials: "Email or password is wrong.",
  limited: "Too many attempts. Wait 15 minutes and try again.",
  notReady: "This account is not ready. Use the invitation email to set your password.",
  unavailable: "Sign-in is not available right now.",
  invalid: "Enter a valid email address and password.",
  forbidden: "This account cannot sign in here.",
  callback: "That link has expired. Request a new one.",
  code: "That code did not work. Check the time on your phone and try again.",
  setup: "The authenticator could not be set up. Refresh the page and try again.",
  mismatch: "Those passwords do not match.",
  short: "Use at least 8 characters.",
  weak: "That password is too easy to guess. Choose a different one.",
  mfa: "Enter the 6-digit code from Google Authenticator, then save the password again.",
  forgot: "If this address is an admin, we sent a link to set a password.",
  missingLink: "Open the link in your invitation email, or request a new one.",
} as const;

export type AdminMessageCode = keyof typeof ADMIN_MESSAGES;
