import Link from "next/link";
import { Heart, User, ChevronDown } from "lucide-react";
import CartHeaderButton from "@/components/layout/CartHeaderButton";

interface IconLinkProps {
  href: string;
  label: string;
  count: number;
  icon: typeof Heart;
}

function IconLink({ href, label, count, icon: Icon }: IconLinkProps) {
  return (
    <Link
      href={href}
      className="group relative flex flex-col items-center gap-0.5 text-ink-700 transition-colors hover:text-primary-600"
    >
      <span className="relative">
        <Icon className="size-5" aria-hidden="true" />
        <span
          className="absolute -right-2 -top-2 flex size-4 items-center justify-center rounded-full bg-primary-600 text-[10px] font-semibold text-white transition-transform group-hover:scale-110"
          aria-hidden="true"
        >
          {count}
        </span>
      </span>
      <span className="hidden text-[11px] font-medium sm:inline">
        {label}
        <span className="sr-only"> ({count} items)</span>
      </span>
    </Link>
  );
}

export default function HeaderActions() {
  return (
    <div className="flex shrink-0 items-center gap-5">
      <IconLink href="/wishlist" label="Wishlist" count={0} icon={Heart} />
      <CartHeaderButton />

      <button
        type="button"
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-left transition-colors hover:bg-gray-50"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-gray-100 text-ink-600">
          <User className="size-4" aria-hidden="true" />
        </span>
        <span className="hidden leading-tight sm:block">
          <span className="block text-[11px] text-ink-400">Login / Register</span>
          <span className="block text-xs font-semibold text-ink-800">
            My Account
          </span>
        </span>
        <ChevronDown className="hidden size-4 text-ink-400 sm:block" aria-hidden="true" />
      </button>
    </div>
  );
}
