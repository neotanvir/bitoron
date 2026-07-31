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
  type ForgotPasswordInput,
  type LoginCredentials,
  type RegisterInput,
  type ResetPasswordInput,
  type Session,
  type User,
} from "@/lib/auth";
import type { AuthenticatedUser } from "@/lib/auth/serverAuth";
import {
  setSessionCookieAction,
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
  const [client] = useState<AuthClient>(() =>
    createBetterAuthClient(createLocalSessionStorage()),
  );
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(initialUser ?? null);
  const [hydrated, setHydrated] = useState(Boolean(initialUser));

  const refreshSession = useCallback(async () => {
    try {
      const serverUser = await getSessionUserAction();
      setAuthUser(serverUser);
    } catch {
      setAuthUser(null);
    }
  }, []);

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
        await setSessionCookieAction();
        setSession(result.session);
        await refreshSession();
        router.refresh();
      }
      return result;
    },
    [client, refreshSession, router],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const result = await client.register(input);
      if (result.ok && result.session) {
        await setSessionCookieAction();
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
