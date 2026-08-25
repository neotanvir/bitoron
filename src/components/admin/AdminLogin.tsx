"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { emailError } from "@/lib/auth";

/**
 * Admin sign-in, rendered inline at `/admin` when there's no admin session.
 * There is no separate admin login URL — the guard swaps this in and the
 * storefront chrome is already excluded from the admin area.
 */
export default function AdminLogin() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const emailErr = emailError(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }

    setLoading(true);
    setError(null);
    const result = await login({ email, password, rememberMe: remember });
    setLoading(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // Stays on the same URL — refresh so the guard re-renders into the
    // dashboard with the now-authenticated session.
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary-600 text-white">
            <ShieldCheck className="size-6" aria-hidden="true" />
          </span>
          <h1 className="text-xl font-extrabold tracking-tight text-ink-900">
            Bitoron<span className="text-primary-600">.bd</span> Admin
          </h1>
          <p className="mt-1 text-sm text-ink-500">Sign in to manage your store.</p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm"
        >
          {error && (
            <p
              role="alert"
              className="rounded-lg bg-accent-500/10 px-3 py-2 text-sm font-medium text-accent-500"
            >
              {error}
            </p>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="admin-email" className="text-sm font-medium text-ink-800">
              Email
            </label>
            <input
              id="admin-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="admin-password" className="text-sm font-medium text-ink-800">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11 rounded-lg border border-gray-200 bg-white px-3 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-ink-600">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="size-4 rounded border-gray-300 text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            />
            Keep me signed in
          </label>

          <button
            type="submit"
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary-600 text-sm font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Lock className="size-4" aria-hidden="true" />
            )}
            Sign in
          </button>

          {/* Dev-only demo hint (M5): never publish privileged account
              identities to production visitors. Stripped from prod builds —
              NODE_ENV is inlined at compile time. */}
          {process.env.NODE_ENV === "development" && (
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-center text-xs text-ink-500">
              Demo: <span className="font-mono">admin@bitoron.bd</span> ·{" "}
              <span className="font-mono">manager@bitoron.bd</span> ·{" "}
              <span className="font-mono">superadmin@bitoron.bd</span> (any password)
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
