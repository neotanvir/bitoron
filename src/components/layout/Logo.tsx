"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ShoppingBag } from "lucide-react";

export default function Logo({
  name = "BITORON.BD",
  tagline = "Grow • Sell • Earn",
  logoUrl,
}: {
  name?: string;
  tagline?: string;
  logoUrl?: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(logoUrl) && !imageFailed;

  const dotIndex = name.lastIndexOf(".");
  const main = dotIndex > 0 ? name.slice(0, dotIndex) : name;
  const suffix = dotIndex > 0 ? name.slice(dotIndex) : "";

  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label={`${name} home`}>
      {showImage ? (
        <Image
          src={logoUrl as string}
          alt={name}
          width={120}
          height={40}
          priority
          unoptimized
          onError={() => setImageFailed(true)}
          className="h-9 w-auto max-w-[140px] object-contain md:h-10"
        />
      ) : (
        <>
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
        </>
      )}
    </Link>
  );
}
