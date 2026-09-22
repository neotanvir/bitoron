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

  if (showImage) {
    return (
      <Link href="/" className="flex flex-col items-center gap-0.5" aria-label={`${name} home`}>
        <span className="text-base font-extrabold leading-none tracking-tight text-ink-900 md:text-lg">
          {main}
          {suffix && <span className="text-primary-600">{suffix}</span>}
        </span>
        <Image
          src={logoUrl as string}
          alt=""
          width={120}
          height={28}
          // Eager, but NOT `priority`. The store name renders as text beside
          // it, so the mark is never the LCP element — yet `priority` emitted
          // a high-priority preload that raced the hero image for the first
          // connection. `eager` keeps it loading immediately without taking
          // the hero's place in the queue.
          loading="eager"
          unoptimized
          onError={() => setImageFailed(true)}
          className="h-6 w-auto max-w-[150px] object-contain md:h-7"
        />
        {tagline && (
          <span className="text-[10px] font-medium leading-none text-ink-400 md:text-[11px]">
            {tagline}
          </span>
        )}
      </Link>
    );
  }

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
