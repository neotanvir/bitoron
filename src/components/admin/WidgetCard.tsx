import Link from "next/link";
import type { ReactNode } from "react";

interface WidgetCardProps {
  title: string;
  action?: { label: string; href: string };
  children: ReactNode;
  className?: string;
}

export default function WidgetCard({ title, action, children, className = "" }: WidgetCardProps) {
  return (
    <section className={`flex flex-col rounded-2xl border border-gray-100 bg-white ${className}`}>
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <h2 className="text-sm font-bold text-ink-900">{title}</h2>
        {action && (
          <Link
            href={action.href}
            className="text-xs font-semibold text-primary-600 hover:text-primary-700"
          >
            {action.label}
          </Link>
        )}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
