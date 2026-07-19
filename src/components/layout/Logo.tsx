import Link from "next/link";
import { ShoppingBag } from "lucide-react";

export default function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Bitoron.bd home">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white">
        <ShoppingBag className="size-5" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-lg font-extrabold tracking-tight text-ink-900">
          BITORON<span className="text-primary-600">.BD</span>
        </span>
        <span className="mt-0.5 text-[11px] font-medium text-ink-400">
          Grow &bull; Sell &bull; Earn
        </span>
      </span>
    </Link>
  );
}
