"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
// Imported from the leaf modules rather than the `@/lib/auth` barrel on
// purpose: the barrel re-exports `betterAuthClient`, so pulling ANY value
// through it drags the whole Better Auth browser SDK into the first load.
import { createLocalSessionStorage } from "@/lib/auth/storage";
import type { AuthClient } from "@/lib/auth/authClient";
import type {
  AuthResult,
  AuthStatus,
  ChangeEmailInput,
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginCredentials,
  RegisterInput,
  ResetPasswordInput,
  Session,
  User,
} from "@/lib/auth/types";
import type { AuthenticatedUser } from "@/lib/auth/serverAuth";
import { planSessionBootstrap, type InitialAuthStatus } from "@/lib/auth/sessionBootstrap";
import {
  clearSessionCookieAction,
  getSessionUserAction,
} from "@/lib/actions/sessionActions";

export type AuthContextUser = User | AuthenticatedUser;

interface AuthContextValue {
  user: AuthContextUser | null;
  session: Session | null;
  status: AuthStatus;
  login: (credentials: LoginCredentials) => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  requestPasswordReset: (input: ForgotPasswordInput) => Promise<AuthResult>;
  resetPassword: (input: ResetPasswordInput) => Promise<AuthResult>;
  verifyEmail: (token: string) => Promise<AuthResult>;
  changePassword: (input: ChangePasswordInput) => Promise<AuthResult>;
  changeEmail: (input: ChangeEmailInput) => Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * App-wide auth state backed by Better Auth & Prisma.
 * Accepts server-derived `initialUser` payload for zero-CLS SSR hydration.
 *
 * `initialAuthStatus` carries HOW the server resolved the viewer, not just
 * who they are. Without it a confirmed guest and a failed lookup both arrive
 * as `initialUser = null`, so every logged-out visitor paid for a redundant
 * `getSessionUserAction()` round-trip re-asking something the layout had
 * already established. It defaults to the old inference so any other caller
 * keeps today's behaviour.
 */
export function AuthProvider({
  children,
  initialUser = null,
  initialAuthStatus,
}: {
  children: ReactNode;
  initialUser?: AuthenticatedUser | null;
  initialAuthStatus?: InitialAuthStatus;
}) {
  const router = useRouter();
  const [storage] = useState(() => createLocalSessionStorage());

  /**
   * The Better Auth browser SDK is ~15 KB gzipped and NOTHING on first paint
   * needs it: the server already told us who the viewer is, and the only
   * mount-time read (`getSession()`) is literally `storage.load()`. Every
   * other use is an auth ACTION — login, register, logout, password/email
   * changes — which is always behind a user interaction and already async.
   *
   * So the SDK is imported on first use instead of at module scope, and
   * warmed during idle time below, which keeps it off the critical path
   * without making the first sign-in click wait for a network round trip.
   */
  const clientRef = useRef<AuthClient | null>(null);
  const ensureClient = useCallback(async (): Promise<AuthClient> => {
    if (!clientRef.current) {
      const { createBetterAuthClient } = await import("@/lib/auth/betterAuthClient");
      clientRef.current = createBetterAuthClient(storage);
    }
    return clientRef.current;
  }, [storage]);
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(initialUser ?? null);
  const [hydrated, setHydrated] = useState(Boolean(initialUser));

  // The locally cached session (localStorage) is only a hydration shortcut. If the
  // server no longer recognizes the session (expired, user deleted, DB reset), the
  // stale cache must be dropped too — otherwise `activeUser` keeps falling back to a
  // User.id that no longer exists in the database, which breaks any FK-constrained
  // write (orders, addresses, wallet actions, ...) made "as" that phantom user.
  const refreshSession = useCallback(async () => {
    try {
      const serverUser = await getSessionUserAction();
      setAuthUser(serverUser);
      if (!serverUser) {
        storage.clear();
        setSession(null);
      }
    } catch {
      setAuthUser(null);
      storage.clear();
      setSession(null);
    }
  }, [storage]);

  // Falls back to the pre-existing inference when no status is supplied, so a
  // caller that only passes `initialUser` behaves exactly as before.
  const resolvedStatus: InitialAuthStatus =
    initialAuthStatus ?? (initialUser ? "authenticated" : "unresolved");

  useEffect(() => {
    const plan = planSessionBootstrap(resolvedStatus);

    // A confirmed guest clears the cached session WITHOUT adopting it first,
    // so no render ever sees a stale phantom user as authenticated. This is
    // the same end state refreshSession() reached via its `!serverUser`
    // branch — reached without asking the server what it just told us.
    if (plan.clearStoredSession) {
      storage.clear();
      setSession(null);
      setAuthUser(null);
    }

    if (plan.adoptStoredSession) {
      // Exactly what `client.getSession()` returned: that method is a direct
      // `storage.load()` read, so this keeps the same value without loading
      // the SDK during hydration.
      setSession(storage.load());
    }

    if (plan.refreshFromServer) {
      refreshSession().finally(() => setHydrated(true));
      return;
    }

    if (plan.hydrateImmediately) {
      setHydrated(true);
    }
  }, [resolvedStatus, refreshSession, storage]);

  /**
   * Warm the deferred SDK once the page is idle, so a later sign-in click
   * never waits on a chunk fetch. Strictly after the load event: the point of
   * deferring it was to keep it out of the critical path, and warming must
   * not put it back.
   */
  useEffect(() => {
    let cancelled = false;
    const warm = () => {
      if (!cancelled) void ensureClient().catch(() => {});
    };
    const schedule = () => {
      const idle = (window as Window & {
        requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
      }).requestIdleCallback;
      if (typeof idle === "function") idle(warm, { timeout: 4000 });
      else window.setTimeout(warm, 2000);
    };

    if (document.readyState === "complete") {
      schedule();
      return () => {
        cancelled = true;
      };
    }
    window.addEventListener("load", schedule, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("load", schedule);
    };
  }, [ensureClient]);

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const client = await ensureClient();
      const result = await client.login(credentials);
      if (result.ok && result.session) {
        setSession(result.session);
        await refreshSession();
        // No setSessionCookieAction call here (removed in M5 — it was a
        // no-op: Better Auth sets its own session cookie on the sign-in
        // response). No router.refresh() here: every caller (LoginForm,
        // AdminLogin) already navigates or re-renders off the updated
        // `status`/`user` once refreshSession() resolves. Calling refresh()
        // here used to race LoginForm's own post-login router.replace() —
        // refresh() could fire while that replace was still in flight and
        // cancel it, stranding the user on a blank, already-authenticated
        // /login (GuestOnly hides the form but the redirect never completed).
        // AdminLogin — which stays on the same URL and relies on a refresh to
        // swap in the dashboard — triggers its own refresh() explicitly
        // instead.
      }
      return result;
    },
    [ensureClient, refreshSession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const client = await ensureClient();
      const result = await client.register(input);
      if (result.ok && result.session) {
        setSession(result.session);
        await refreshSession();
        router.refresh();
      }
      return result;
    },
    [ensureClient, refreshSession, router],
  );

  const logout = useCallback(async () => {
    const client = await ensureClient();
    await client.logout();
    await clearSessionCookieAction();
    setSession(null);
    setAuthUser(null);
    router.refresh();
    router.push("/login");
  }, [ensureClient, router]);

  const requestPasswordReset = useCallback(
    async (input: ForgotPasswordInput) => (await ensureClient()).requestPasswordReset(input),
    [ensureClient],
  );

  const resetPassword = useCallback(
    async (input: ResetPasswordInput) => (await ensureClient()).resetPassword(input),
    [ensureClient],
  );

  const changePassword = useCallback(
    async (input: ChangePasswordInput) => (await ensureClient()).changePassword(input),
    [ensureClient],
  );

  const changeEmail = useCallback(
    async (input: ChangeEmailInput) => (await ensureClient()).changeEmail(input),
    [ensureClient],
  );

  const verifyEmail = useCallback(
    async (token: string) => {
      const client = await ensureClient();
      const result = await client.verifyEmail(token);
      if (result.ok && result.session) {
        setSession(result.session);
        await refreshSession();
      }
      return result;
    },
    [ensureClient, refreshSession],
  );

  const activeUser = authUser ?? session?.user ?? null;

  const status: AuthStatus = !hydrated
    ? "loading"
    : activeUser
      ? "authenticated"
      : "unauthenticated";

  const value = useMemo<AuthContextValue>(
    () => ({
      user: activeUser,
      session,
      status,
      login,
      register,
      logout,
      refreshSession,
      requestPasswordReset,
      resetPassword,
      verifyEmail,
      changePassword,
      changeEmail,
    }),
    [
      activeUser,
      session,
      status,
      login,
      register,
      logout,
      refreshSession,
      requestPasswordReset,
      resetPassword,
      verifyEmail,
      changePassword,
      changeEmail,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
