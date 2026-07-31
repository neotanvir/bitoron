"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { getRoleDashboard } from "@/lib/auth";

interface GuestOnlyProps {
  children: ReactNode;
  /** Where to send already-authenticated users. Defaults to the home page or role dashboard. */
  redirectTo?: string;
}

/**
 * Renders its children only for guests. Authenticated users are redirected to
 * `redirectTo` or their role-specific dashboard.
 */
export default function GuestOnly({ children, redirectTo = "/" }: GuestOnlyProps) {
  const { status, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") {
      const roles = user && "roles" in user ? user.roles : user && "role" in user && user.role ? [user.role] : [];
      const destination = redirectTo && redirectTo !== "/" ? redirectTo : getRoleDashboard(roles);
      router.replace(destination);
    }
  }, [status, redirectTo, user, router]);

  if (status === "authenticated") {
    return null;
  }

  return <>{children}</>;
}
