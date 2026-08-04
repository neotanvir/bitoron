"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";

export default function StickyMobileCta() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    function handleScroll() {
      setShow(window.scrollY > 400);
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  if (!show) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-gray-200 bg-white/95 p-3 shadow-2xl backdrop-blur sm:hidden transition-all duration-300">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-xs font-extrabold text-ink-900">Start Your Business</span>
          <span className="text-[10px] text-success-600 font-semibold">100% Free · No Capital</span>
        </div>
        <Button href="/register?role=reseller" size="md" className="shrink-0 !h-9 !px-4 text-xs">
          Become a Reseller
        </Button>
      </div>
    </div>
  );
}
