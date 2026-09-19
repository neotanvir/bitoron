/**
 * Restore authorization limits. Plain constants with no imports, so both the
 * server (restoreCode.ts / restoreFlow.ts) and the browser (RestoreWizard)
 * show and enforce the same numbers.
 */

/** Digits in an emailed authorization code. */
export const RESTORE_CODE_LENGTH = 8;
export const RESTORE_CODE_TTL_MINUTES = 10;
/** Wrong or right guesses allowed per restore request (resending a code does not reset this). */
export const RESTORE_CODE_MAX_ATTEMPTS = 5;
export const RESTORE_CODE_MAX_SENDS = 3;
export const RESTORE_CODE_RESEND_COOLDOWN_SECONDS = 60;
/** How long a PENDING_CODE request stays usable. */
export const RESTORE_REQUEST_TTL_MINUTES = 20;
/** How long a CODE_VERIFIED authorization may wait before it must be claimed. */
export const RESTORE_AUTHORIZATION_WINDOW_MINUTES = 10;
/** Default maximum age of the SUPER_ADMIN's sign-in session when requesting a restore. */
export const RESTORE_SESSION_MAX_AGE_MINUTES_DEFAULT = 12 * 60;
export const RESTORE_OPERATION = "RESTORE_APPLICATION_DATA";
