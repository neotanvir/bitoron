"use client";

import type { ReactNode } from "react";
import { useCanSeeResellerInfo } from "@/lib/auth/resellerAccess";

interface ResellerOnlyProps {
  children: ReactNode;
}

/**
 * Client-side gate that renders its children only for ADMIN/RESELLER viewers.
 * Used to hide reseller-only sections (e.g. the Reseller Kit) on otherwise
 * server-rendered pages. Guests and retail customers see nothing here.
 */
export default function ResellerOnly({ children }: ResellerOnlyProps) {
  if (!useCanSeeResellerInfo()) return null;
  return <>{children}</>;
}
