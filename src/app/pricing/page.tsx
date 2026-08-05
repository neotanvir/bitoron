import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Pricing | Bitoron.bd",
  description:
    "Bitoron.bd reseller plans — Starter, Premium, and Business Pro. Set your own markup and keep the profit on every order.",
};

interface PricingPlan {
  name: string;
  price: string;
  features: string[];
  ctaHref: string;
  ctaLabel: string;
  highlighted?: boolean;
}

const plans: PricingPlan[] = [
  {
    name: "Starter",
    price: "৳999",
    features: [
      "Full Account Registration",
      "Access to 5,000+ Products",
      "Earn Profit on Every Order",
      "Personal Reseller Dashboard",
      "Digital Wallet & Instant Payouts",
      "Basic Marketing Materials",
    ],
    ctaHref: "/register?role=reseller",
    ctaLabel: "Choose Starter",
  },
  {
    name: "Premium",
    price: "৳1,999",
    features: [
      "Everything in Starter, plus:",
      "Personal Brand Name Integration",
      "Logo on Marketing Materials",
      "Premium Marketing Assets & Templates",
      "Priority Customer Support",
      "Exclusive Campaign Pricing",
      "Advanced Wallet Analytics",
    ],
    ctaHref: "/register?role=reseller&plan=premium",
    ctaLabel: "Choose Premium",
    highlighted: true,
  },
  {
    name: "Business Pro",
    price: "৳2,999",
    features: [
      "Everything in Premium, plus:",
      "Dedicated Branded Storefront Website",
      "Advanced Analytics & Customer Data",
      "Team & Staff Sub-Accounts Support",
      "1-on-1 Business Strategy Consultation",
      "Early Access to New High-Margin Imports",
      "Future Automation & API Integration",
    ],
    ctaHref: "/register?role=reseller&plan=pro",
    ctaLabel: "Get Business Pro",
  },
];

export default function PricingPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="Simple, transparent pricing"
        description="Choose the reseller plan that fits your business — you earn the difference between your selling price and the catalog price on every order."
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Pricing" }]}
      />

      <Container className="mt-10">
        <div className="grid gap-6 lg:grid-cols-3 lg:items-stretch">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col rounded-3xl border bg-white p-8 shadow-sm ${
                plan.highlighted ? "border-2 border-primary-500 shadow-xl" : "border-primary-100"
              }`}
            >
              <p className="text-sm font-semibold uppercase tracking-wide text-primary-600">
                {plan.name}
              </p>
              <div className="mt-2 flex items-end gap-2">
                <span className="text-4xl font-extrabold text-ink-900">{plan.price}</span>
                <span className="pb-1 text-sm text-ink-500">/year</span>
              </div>

              <ul className="mt-6 flex flex-1 flex-col gap-3">
                {plan.features.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-ink-700">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-success-500/10 text-success-600">
                      <Check className="size-3.5" aria-hidden="true" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <Button href={plan.ctaHref} variant={plan.highlighted ? "primary" : "outline"} className="w-full">
                  {plan.ctaLabel}
                </Button>
              </div>
            </div>
          ))}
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
