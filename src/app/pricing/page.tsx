import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Pricing | Bitoron.bd",
  description:
    "Bitoron.bd is free to join. Set your own markup and keep the profit on every order — no subscription, no hidden fees.",
};

const included = [
  "Free reseller account — no subscription",
  "Access to the full product catalog",
  "Set your own markup and keep the profit",
  "Bitoron sources, packs, and delivers every order",
  "Cash on delivery and online payments supported",
  "Wallet with profit tracking and withdrawals",
];

export default function PricingPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="Simple, transparent pricing"
        description="Bitoron is free to join. You earn the difference between your selling price and the catalog price — that’s your profit."
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Pricing" }]}
      />

      <Container className="mt-10">
        <div className="mx-auto max-w-xl rounded-3xl border border-primary-100 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wide text-primary-600">
            Reseller plan
          </p>
          <div className="mt-2 flex items-end gap-2">
            <span className="text-4xl font-extrabold text-ink-900">Free</span>
            <span className="pb-1 text-sm text-ink-500">forever</span>
          </div>
          <p className="mt-2 text-sm text-ink-500">
            No upfront cost. You only ever pay Bitoron&rsquo;s catalog price when a customer orders —
            and you set the price they pay.
          </p>

          <ul className="mt-6 flex flex-col gap-3">
            {included.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-ink-700">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-500/10 text-success-600">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                {item}
              </li>
            ))}
          </ul>

          <div className="mt-8">
            <Button href="/register" className="w-full">
              Get Started Free
            </Button>
          </div>
        </div>

        <p className="mx-auto mt-6 max-w-xl text-center text-sm text-ink-500">
          Questions about how profit works?{" "}
          <Link href="/contact" className="font-semibold text-primary-600 hover:text-primary-700">
            Talk to our team
          </Link>
          .
        </p>
      </Container>
    </div>
  );
}
