"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { buildLoginUrl } from "@/lib/auth";

interface ProtectedRouteProps {
  children: ReactNode;
}

/**
 * Gates its children behind an authenticated session. While the session is
 * loading it shows a spinner; if unauthenticated it redirects to login with a
 * `redirect` param pointing back to the current path.
 */
export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(buildLoginUrl(pathname));
    }
  }, [status, pathname, router]);

  if (status === "authenticated") {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-64 items-center justify-center py-16 text-ink-400">
      <Loader2 className="size-6 animate-spin" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
