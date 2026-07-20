"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { buildLoginUrl } from "@/lib/auth";
import { isAdminUser } from "@/lib/admin";

/**
 * Restricts `/admin` to admin users. Unauthenticated visitors go to login
 * (returning to /admin after); authenticated non-admins are sent home. Uses
 * the existing AuthProvider — a real deployment would additionally enforce this
 * server-side (middleware / session) since this check is client-side.
 */
export default function AdminGuard({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const router = useRouter();
  const admin = isAdminUser(user);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(buildLoginUrl("/admin"));
    } else if (status === "authenticated" && !admin) {
      router.replace("/");
    }
  }, [status, admin, router]);

  if (status === "authenticated" && admin) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 text-ink-400">
      <Loader2 className="size-6 animate-spin" aria-hidden="true" />
      <span className="sr-only">Checking access…</span>
    </div>
  );
}
