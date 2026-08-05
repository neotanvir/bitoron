import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { DashboardStat } from "@/lib/admin";

interface StatCardProps {
  stat: DashboardStat;
}

export default function StatCard({ stat }: StatCardProps) {
  const { icon: Icon, label, value, deltaLabel, trend, href } = stat;

  const content = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-ink-500">{label}</span>
        <span className="flex size-9 items-center justify-center rounded-full bg-primary-50 text-primary-600">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="text-2xl font-bold text-ink-900">{value}</p>
      {deltaLabel && (
        <p
          className={`flex items-center gap-1 text-xs font-semibold ${
            trend === "down" ? "text-accent-500" : "text-success-600"
          }`}
        >
          {trend === "down" ? (
            <ArrowDownRight className="size-3.5" aria-hidden="true" />
          ) : (
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          )}
          {deltaLabel}
        </p>
      )}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="flex cursor-pointer flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-5 transition-all duration-150 ease-out hover:border-primary-200 hover:shadow-sm active:scale-[0.99]"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-5">{content}</div>
  );
}
