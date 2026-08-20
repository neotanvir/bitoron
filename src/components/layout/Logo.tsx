import Link from "next/link";
import { ShoppingBag } from "lucide-react";

export default function Logo({
  name = "BITORON.BD",
  tagline = "Grow • Sell • Earn",
}: {
  name?: string;
  tagline?: string;
}) {
  const dotIndex = name.lastIndexOf(".");
  const main = dotIndex > 0 ? name.slice(0, dotIndex) : name;
  const suffix = dotIndex > 0 ? name.slice(dotIndex) : "";

  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label={`${name} home`}>
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white">
        <ShoppingBag className="size-5" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-lg font-extrabold tracking-tight text-ink-900">
          {main}
          {suffix && <span className="text-primary-600">{suffix}</span>}
        </span>
        {tagline && (
          <span className="mt-0.5 text-[11px] font-medium text-ink-400">{tagline}</span>
        )}
      </span>
    </Link>
  );
}
