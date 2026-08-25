"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  createBetterAuthClient,
  createLocalSessionStorage,
  type AuthClient,
  type AuthResult,
  type AuthStatus,
  type ChangeEmailInput,
  type ChangePasswordInput,
  type ForgotPasswordInput,
  type LoginCredentials,
  type RegisterInput,
  type ResetPasswordInput,
  type Session,
  type User,
} from "@/lib/auth";
import type { AuthenticatedUser } from "@/lib/auth/serverAuth";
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
 */
export function AuthProvider({
  children,
  initialUser = null,
}: {
  children: ReactNode;
  initialUser?: AuthenticatedUser | null;
}) {
  const router = useRouter();
  const [storage] = useState(() => createLocalSessionStorage());
  const [client] = useState<AuthClient>(() => createBetterAuthClient(storage));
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

  useEffect(() => {
    const localSession = client.getSession();
    setSession(localSession);

    if (!initialUser) {
      refreshSession().finally(() => setHydrated(true));
    } else {
      setHydrated(true);
    }
  }, [client, initialUser, refreshSession]);

  const login = useCallback(
    async (credentials: LoginCredentials) => {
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
    [client, refreshSession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const result = await client.register(input);
      if (result.ok && result.session) {
        setSession(result.session);
        await refreshSession();
        router.refresh();
      }
      return result;
    },
    [client, refreshSession, router],
  );

  const logout = useCallback(async () => {
    await client.logout();
    await clearSessionCookieAction();
    setSession(null);
    setAuthUser(null);
    router.refresh();
    router.push("/login");
  }, [client, router]);

  const requestPasswordReset = useCallback(
    (input: ForgotPasswordInput) => client.requestPasswordReset(input),
    [client],
  );

  const resetPassword = useCallback(
    (input: ResetPasswordInput) => client.resetPassword(input),
    [client],
  );

  const changePassword = useCallback(
    (input: ChangePasswordInput) => client.changePassword(input),
    [client],
  );

  const changeEmail = useCallback(
    (input: ChangeEmailInput) => client.changeEmail(input),
    [client],
  );

  const verifyEmail = useCallback(
    async (token: string) => {
      const result = await client.verifyEmail(token);
      if (result.ok && result.session) {
        setSession(result.session);
        await refreshSession();
      }
      return result;
    },
    [client, refreshSession],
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
