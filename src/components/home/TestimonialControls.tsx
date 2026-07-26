"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface TestimonialControlsProps {
  targetId: string;
}

export default function TestimonialControls({ targetId }: TestimonialControlsProps) {
  function scrollByCard(direction: 1 | -1) {
    if (typeof document === "undefined") return;
    const scroller = document.getElementById(targetId);
    if (!scroller) return;
    const card = scroller.querySelector("li");
    const distance = (card?.clientWidth ?? 320) + 24;
    scroller.scrollBy({ left: direction * distance, behavior: "smooth" });
  }

  return (
    <div className="mt-6 flex items-center justify-center gap-3">
      <button
        type="button"
        onClick={() => scrollByCard(-1)}
        aria-label="Previous testimonial"
        className="flex size-10 items-center justify-center rounded-full border border-gray-200 text-ink-600 transition-colors hover:border-primary-300 hover:text-primary-600"
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => scrollByCard(1)}
        aria-label="Next testimonial"
        className="flex size-10 items-center justify-center rounded-full border border-gray-200 text-ink-600 transition-colors hover:border-primary-300 hover:text-primary-600"
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
