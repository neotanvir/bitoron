"use client";

import { useState } from "react";
import Container from "@/components/ui/Container";
import { ChevronDown } from "lucide-react";

const faqs = [
  {
    question: "How do I join?",
    answer:
      "Simply click 'Become a Reseller' and register your free account using your phone number or email. You gain immediate access to the catalog and dashboard.",
  },
  {
    question: "Is there any investment?",
    answer:
      "No. Bitoron is 100% zero investment. You do not need to buy inventory or pay upfront product costs. You only collect orders from customers.",
  },
  {
    question: "How do I earn?",
    answer:
      "You set your own selling price above Bitoron's catalog wholesale price. The difference is your profit margin, which is credited automatically upon order delivery.",
  },
  {
    question: "How do I withdraw?",
    answer:
      "Go to your Wallet in the Reseller Portal, enter your desired withdrawal amount, and select bKash, Nagad, or Bank. Funds are processed within 24 hours.",
  },
  {
    question: "Who handles delivery?",
    answer:
      "Bitoron handles end-to-end logistics. We pick, pack, ship, and collect Cash on Delivery across all 64 districts in Bangladesh.",
  },
  {
    question: "Can I build my own brand?",
    answer:
      "Yes! With our Premium and Business Pro packages, your personal brand name and custom logo are printed on marketing materials and delivery parcels.",
  },
];

export default function ResellerFaqAccordion() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  function toggle(idx: number) {
    setOpenIndex(openIndex === idx ? null : idx);
  }

  return (
    <section className="py-16 sm:py-20 bg-white" aria-labelledby="faq-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
            Got Questions?
          </span>
          <h2
            id="faq-heading"
            className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl lg:text-4xl"
          >
            Frequently Asked Questions
          </h2>
          <p className="mt-3 text-sm text-ink-600 sm:text-base">
            Everything you need to know about getting started as a Bitoron reseller.
          </p>
        </div>

        <div className="mt-12 max-w-3xl mx-auto flex flex-col gap-4">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={faq.question}
                className="overflow-hidden rounded-2xl border border-gray-200 bg-white transition-all"
              >
                <button
                  type="button"
                  onClick={() => toggle(idx)}
                  className="flex w-full items-center justify-between p-5 text-left text-base font-bold text-ink-900 transition-colors hover:text-primary-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
                  aria-expanded={isOpen}
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    className={`size-5 text-ink-400 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-primary-600" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 pt-0 text-sm leading-relaxed text-ink-600 border-t border-gray-100/60 mt-1">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
