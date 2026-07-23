import { ChevronDown } from "lucide-react";
import type { FaqItem } from "@/lib/productDetail";

interface FaqAccordionProps {
  faqs: FaqItem[];
}

/**
 * FAQ list built on native `<details>`/`<summary>` — fully accessible by
 * default (keyboard + screen-reader) and degrades gracefully without JS. The
 * chevron rotates via the `group-open` variant when a panel opens.
 */
export default function FaqAccordion({ faqs }: FaqAccordionProps) {
  if (faqs.length === 0) {
    return (
      <p className="text-sm text-ink-500">No frequently asked questions yet.</p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {faqs.map((faq) => (
        <li key={faq.id}>
          <details className="group rounded-2xl border border-gray-100 bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-sm font-semibold text-ink-900 transition hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 [&::-webkit-details-marker]:hidden">
              {faq.question}
              <ChevronDown
                className="size-4 shrink-0 text-ink-400 transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <p className="px-4 pb-4 text-sm leading-relaxed text-ink-600">{faq.answer}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
