import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import IconCircle from "@/components/ui/IconCircle";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/** Generic empty-state placeholder — reuse wherever a filtered/searched list can come back with no results. */
export default function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-200 px-6 py-16 text-center ${className}`}
    >
      <IconCircle icon={icon} className="size-14" iconClassName="size-6" />
      <h3 className="text-base font-semibold text-ink-900">{title}</h3>
      {description && <p className="max-w-sm text-sm text-ink-500">{description}</p>}
      {action}
    </div>
  );
}
