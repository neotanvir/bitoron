"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import CartHeaderButton from "@/components/layout/CartHeaderButton";
import AccountMenu from "@/components/auth/AccountMenu";
import InstallAppHeaderButton from "@/components/pwa/InstallAppHeaderButton";
import { useWishlist } from "@/components/wishlist/WishlistProvider";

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
  const { count } = useWishlist();
  return (
    <div className="flex w-full items-center gap-5">
      <InstallAppHeaderButton />
      <IconLink href="/wishlist" label="Wishlist" count={count} icon={Heart} />
      <CartHeaderButton />
      <div className="ml-auto flex items-center justify-end">
        <AccountMenu />
      </div>
    </div>
  );
}
