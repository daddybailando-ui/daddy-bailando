/** Listeners stay signed in for 30 days (FR-ACC-09). Used by the browser, server and proxy clients. */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export const AUTH_COOKIE_OPTIONS = { maxAge: SESSION_MAX_AGE_SECONDS } as const;
