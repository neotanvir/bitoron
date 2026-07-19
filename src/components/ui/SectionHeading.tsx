import type { ReactNode } from "react";

interface SectionHeadingProps {
  title: string;
  action?: ReactNode;
  className?: string;
}

export default function SectionHeading({
  title,
  action,
  className = "",
}: SectionHeadingProps) {
  return (
    <div className={`flex items-center justify-between gap-4 ${className}`}>
      <h2 className="text-xl font-bold text-ink-900 sm:text-2xl">{title}</h2>
      {action}
    </div>
  );
}
