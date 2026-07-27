"use client";

import { useCanSeeResellerInfo } from "@/lib/auth/resellerAccess";
import { formatTaka } from "@/lib/format";

interface ResellerProfitPillProps {
  profit: number;
  className?: string;
}

/**
 * Lightweight Client Component leaf that conditionally displays a reseller profit
 * badge ONLY for authenticated resellers/admins. Safe to render inside Server
 * Components like `ProductCard` and `ProductPriceBlock` without converting them to
 * client components.
 */
export default function ResellerProfitPill({
  profit,
  className = "",
}: ResellerProfitPillProps) {
  const canSee = useCanSeeResellerInfo();
  if (!canSee || profit <= 0) return null;

  return (
    <span
      className={`inline-flex w-fit items-center rounded-full bg-success-500/10 px-2 py-0.5 text-[11px] font-semibold text-success-600 ${className}`}
    >
      Profit {formatTaka(profit)}
    </span>
  );
}
