import type { LucideIcon } from "lucide-react";

export type PlaceholderTone =
  | "amber"
  | "rose"
  | "sky"
  | "emerald"
  | "violet"
  | "orange"
  | "neutral";

const toneClasses: Record<PlaceholderTone, string> = {
  amber: "from-amber-100 to-amber-200 text-amber-600",
  rose: "from-rose-100 to-rose-200 text-rose-500",
  sky: "from-sky-100 to-sky-200 text-sky-600",
  emerald: "from-emerald-100 to-emerald-200 text-emerald-600",
  violet: "from-violet-100 to-violet-200 text-violet-600",
  orange: "from-primary-100 to-primary-200 text-primary-600",
  neutral: "from-gray-100 to-gray-200 text-gray-500",
};

interface PlaceholderArtProps {
  icon: LucideIcon;
  tone?: PlaceholderTone;
  className?: string;
  iconClassName?: string;
}

/**
 * Decorative stand-in for real photography/illustration assets, rendered as a
 * soft brand-toned gradient with a representative icon. Swap for real images
 * once product/marketing photography is available.
 */
export default function PlaceholderArt({
  icon: Icon,
  tone = "neutral",
  className = "",
  iconClassName = "size-8",
}: PlaceholderArtProps) {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center bg-gradient-to-br ${toneClasses[tone]} ${className}`}
    >
      <Icon className={iconClassName} strokeWidth={1.5} />
    </div>
  );
}
