"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";

interface GuestOnlyProps {
  children: ReactNode;
  /** Where to send already-authenticated users. Defaults to the home page. */
  redirectTo?: string;
}

/**
 * Renders its children only for guests. Authenticated users are redirected to
 * `redirectTo` (e.g. the checkout they came from). Children render optimistically
 * while the session loads so guests never see a blank flash.
 */
export default function GuestOnly({ children, redirectTo = "/" }: GuestOnlyProps) {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") {
      router.replace(redirectTo);
    }
  }, [status, redirectTo, router]);

  if (status === "authenticated") {
    return null;
  }

  return <>{children}</>;
}
