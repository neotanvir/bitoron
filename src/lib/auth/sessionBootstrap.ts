/**
 * How the server resolved the viewer while rendering the current request.
 *
 * The distinction that matters is between the two "no user" cases:
 *
 *   guest      — the server checked and there is NO session. Authoritative.
 *   unresolved — the server could not tell (the session lookup or the
 *                role/permission load threw). Carries no information, so the
 *                client must ask again before trusting anything it has cached.
 *
 * Collapsing these two into `null` is what made every logged-out visitor pay
 * for a redundant `getSessionUserAction()` round-trip on every page load: the
 * layout had already established they were a guest, but the client could not
 * tell that apart from "the server did not know".
 */
export type InitialAuthStatus = "authenticated" | "guest" | "unresolved";

/**
 * What the AuthProvider should do on mount, given the server's resolution.
 *
 * Pure and UI-free so the decision can be tested exhaustively without a React
 * renderer, a browser, or a database.
 */
export interface SessionBootstrapPlan {
  /**
   * Drop the locally cached session. Required whenever the cached session
   * cannot be trusted — otherwise `activeUser` keeps falling back to a
   * `session.user` whose `User.id` may no longer exist in the database, and
   * any FK-constrained write (orders, addresses, wallet actions) made "as"
   * that phantom user fails.
   */
  clearStoredSession: boolean;
  /** Adopt the locally cached session into React state. */
  adoptStoredSession: boolean;
  /** Ask the server who the viewer is (a server-action round-trip). */
  refreshFromServer: boolean;
  /** Finish hydration immediately instead of waiting on the server. */
  hydrateImmediately: boolean;
}

/**
 * Decides the mount behaviour for a given server resolution.
 *
 * authenticated — the server already sent the user. Adopt the cached session
 *                 for its client-side fields and hydrate; no round-trip.
 *
 * guest         — the server authoritatively reported no session for this
 *                 request, so any cached session is stale BY DEFINITION.
 *                 Clear it and hydrate, with no round-trip. This is exactly
 *                 the state `refreshSession()` would have arrived at (its
 *                 `!serverUser` branch clears storage and nulls the session),
 *                 reached without asking the server something it just told us.
 *                 The cached session is never adopted here, so there is not
 *                 even a transient render in which a stale phantom user looks
 *                 authenticated.
 *
 * unresolved    — no information. Preserve the original behaviour exactly:
 *                 adopt the cached session, then verify it against the server
 *                 and let `refreshSession()` clear it if the server disowns it.
 */
export function planSessionBootstrap(status: InitialAuthStatus): SessionBootstrapPlan {
  switch (status) {
    case "authenticated":
      return {
        clearStoredSession: false,
        adoptStoredSession: true,
        refreshFromServer: false,
        hydrateImmediately: true,
      };
    case "guest":
      return {
        clearStoredSession: true,
        adoptStoredSession: false,
        refreshFromServer: false,
        hydrateImmediately: true,
      };
    case "unresolved":
    default:
      return {
        clearStoredSession: false,
        adoptStoredSession: true,
        refreshFromServer: true,
        hydrateImmediately: false,
      };
  }
}
