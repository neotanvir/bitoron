import type { SessionStorage } from "./storage";
import type {
  AuthResult,
  ForgotPasswordInput,
  LoginCredentials,
  RegisterInput,
  ResetPasswordInput,
  Session,
  User,
} from "./types";

/**
 * The contract the UI depends on. `AuthProvider` talks only to this interface,
 * so the mock implementation below can be replaced by a Better Auth / NextAuth
 * adapter (or any backend client) without changing a single component. Methods
 * are async to match those libraries' network-backed APIs.
 */
export interface AuthClient {
  getSession(): Session | null;
  login(credentials: LoginCredentials): Promise<AuthResult>;
  register(input: RegisterInput): Promise<AuthResult>;
  logout(): Promise<void>;
  requestPasswordReset(input: ForgotPasswordInput): Promise<AuthResult>;
  resetPassword(input: ResetPasswordInput): Promise<AuthResult>;
  verifyEmail(token: string): Promise<AuthResult>;
}

interface RegisteredUser {
  id: string;
  name: string;
  phone?: string;
  emailVerified: boolean;
}

const REGISTRY_KEY = "bitoron.users.v1";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function loadRegistry(): Record<string, RegisteredUser> {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(REGISTRY_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, RegisteredUser>)
      : {};
  } catch {
    return {};
  }
}

function saveRegistry(registry: Record<string, RegisteredUser>): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(REGISTRY_KEY, JSON.stringify(registry));
  } catch {
    // Best-effort persistence.
  }
}

function generateId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Derives a display name from an email local-part when none is registered. */
function deriveName(email: string): string {
  const localPart = email.split("@")[0] ?? "there";
  const cleaned = localPart.replace(/[._-]+/g, " ").trim();
  return cleaned ? cleaned.replace(/\b\w/g, (char) => char.toUpperCase()) : "there";
}

/** Simulates network latency so loading states behave like a real client. */
function delay(ms = 350): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSession(user: User, persistent: boolean): Session {
  return { user, createdAt: new Date().toISOString(), persistent };
}

/**
 * In-memory / localStorage mock of `AuthClient`. It never contacts a server:
 * login succeeds for any well-formed credentials (names come from the local
 * registry when a matching account was registered), register blocks duplicate
 * emails, and password reset / email verification are simulated. No passwords
 * are ever stored.
 */
export function createMockAuthClient(storage: SessionStorage): AuthClient {
  return {
    getSession() {
      return storage.load();
    },

    async login(credentials) {
      await delay();
      const email = credentials.email.toLowerCase().trim();
      const registry = loadRegistry();
      const registered = registry[email];
      const role: User["role"] = (registered as unknown as { role?: User["role"] })?.role ?? (email.includes("admin") ? "ADMIN" : email.includes("reseller") ? "RESELLER" : "CUSTOMER");
      const user: User = {
        id: registered?.id ?? generateId("usr"),
        name: registered?.name ?? deriveName(email),
        email,
        role,
        phone: registered?.phone,
        emailVerified: registered?.emailVerified ?? true,
      };
      const session = buildSession(user, credentials.rememberMe);
      storage.save(session);
      return { ok: true, session };
    },

    async register(input) {
      await delay();
      const email = input.email.toLowerCase().trim();
      const registry = loadRegistry();
      if (registry[email]) {
        return { ok: false, error: "An account with this email already exists." };
      }
      const user: User = {
        id: generateId("usr"),
        name: input.name.trim(),
        email,
        phone: input.phone.trim(),
        emailVerified: false,
      };
      registry[email] = {
        id: user.id,
        name: user.name,
        phone: user.phone,
        emailVerified: false,
      };
      saveRegistry(registry);
      const session = buildSession(user, true);
      storage.save(session);
      return { ok: true, session };
    },

    async logout() {
      await delay(150);
      storage.clear();
    },

    async requestPasswordReset() {
      await delay();
      // Always report success so we never reveal whether an email is registered.
      return { ok: true };
    },

    async resetPassword() {
      await delay();
      return { ok: true };
    },

    async verifyEmail() {
      await delay();
      const session = storage.load();
      if (!session) return { ok: true };

      const updated: Session = {
        ...session,
        user: { ...session.user, emailVerified: true },
      };
      storage.save(updated);

      const registry = loadRegistry();
      const registered = registry[session.user.email];
      if (registered) {
        registry[session.user.email] = { ...registered, emailVerified: true };
        saveRegistry(registry);
      }

      return { ok: true, session: updated };
    },
  };
}
