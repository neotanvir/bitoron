import type { LucideIcon } from "lucide-react";

interface IconCircleProps {
  icon: LucideIcon;
  className?: string;
  iconClassName?: string;
}

export default function IconCircle({
  icon: Icon,
  className = "",
  iconClassName = "size-5",
}: IconCircleProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-primary-50 text-primary-600 ${className}`}
    >
      <Icon className={iconClassName} aria-hidden="true" />
    </span>
  );
}
