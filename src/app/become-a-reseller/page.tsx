import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import PageHeader from "@/components/layout/PageHeader";
import IconCircle from "@/components/ui/IconCircle";
import { featureHighlights, howItWorksSteps } from "@/data/home";

export const metadata: Metadata = {
  title: "Become a Reseller | Bitoron.bd",
  description:
    "Start a zero-investment reselling business with Bitoron.bd. Pick products, share them with your audience, and earn profit on every order — we handle the rest.",
};

const pricingIncluded = [
  "Free reseller account — no subscription",
  "Access to the full product catalog",
  "Set your own markup and keep the profit",
  "Bitoron sources, packs, and delivers every order",
  "Cash on delivery and online payments supported",
  "Wallet with profit tracking and withdrawals",
];

const resellerFaqs = [
  {
    question: "Do I need to buy inventory upfront?",
    answer:
      "No. Bitoron is zero-investment. You only pay the catalog price after a customer orders and pays you — your markup is your profit.",
  },
  {
    question: "How do I get paid?",
    answer:
      "Your profit is credited to your Bitoron wallet after an order is delivered. You can withdraw your balance anytime.",
  },
  {
    question: "Who handles delivery?",
    answer:
      "Bitoron handles sourcing, packing, and nationwide delivery. You only share products and collect orders.",
  },
  {
    question: "Is there a joining fee?",
    answer: "No. The reseller account is free forever — no subscription, no hidden fees.",
  },
];

export default function BecomeAResellerPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="Become a Reseller"
        description="Start earning with zero investment. Bitoron handles sourcing, packing, and nationwide delivery — you focus on selling."
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Become a Reseller" }]}
      >
        <div className="flex flex-wrap gap-3">
          <Button href="/register">Join Free</Button>
          <Button href="/products" variant="secondary">
            Browse Products
          </Button>
        </div>
      </PageHeader>

      <Container className="mt-10 flex flex-col gap-14">
        {/* Benefits */}
        <section aria-labelledby="why-heading">
          <h2 id="why-heading" className="text-xl font-bold text-ink-900">
            Why resellers choose Bitoron
          </h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featureHighlights.map((feature) => (
              <li key={feature.title} className="flex items-start gap-3 rounded-2xl bg-gray-50 p-4">
                <IconCircle icon={feature.icon} className="size-10" iconClassName="size-5" />
                <div>
                  <p className="font-semibold text-ink-900">{feature.title}</p>
                  <p className="text-sm text-ink-500">{feature.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* How it works */}
        <section aria-labelledby="steps-heading">
          <h2 id="steps-heading" className="text-xl font-bold text-ink-900">
            How it works
          </h2>
          <ol className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {howItWorksSteps.map((step) => (
              <li
                key={step.number}
                className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-5"
              >
                <div className="flex items-center gap-3">
                  <IconCircle icon={step.icon} className="size-11" iconClassName="size-5" />
                  <span className="text-sm font-bold text-primary-600">Step {step.number}</span>
                </div>
                <h3 className="font-semibold text-ink-900">{step.title}</h3>
                <p className="text-sm text-ink-500">{step.description}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Pricing */}
        <section aria-labelledby="pricing-heading">
          <h2 id="pricing-heading" className="text-xl font-bold text-ink-900">
            Simple, transparent pricing
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            Bitoron is free to join. You earn the difference between your selling price and the
            catalog price — that&apos;s your profit.
          </p>
          <div className="mx-auto mt-6 max-w-xl rounded-3xl border border-primary-100 bg-white p-8 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-wide text-primary-600">
              Reseller plan
            </p>
            <div className="mt-2 flex items-end gap-2">
              <span className="text-4xl font-extrabold text-ink-900">Free</span>
              <span className="pb-1 text-sm text-ink-500">forever</span>
            </div>
            <p className="mt-2 text-sm text-ink-500">
              No upfront cost. You only ever pay Bitoron&apos;s catalog price when a customer orders —
              and you set the price they pay.
            </p>
            <ul className="mt-6 flex flex-col gap-3">
              {pricingIncluded.map((item) => (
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
        </section>

        {/* FAQ */}
        <section aria-labelledby="faq-heading">
          <h2 id="faq-heading" className="text-xl font-bold text-ink-900">
            Frequently asked questions
          </h2>
          <ul className="mt-6 flex flex-col gap-3">
            {resellerFaqs.map((faq) => (
              <li key={faq.question} className="rounded-2xl border border-gray-100 bg-white p-5">
                <p className="font-semibold text-ink-900">{faq.question}</p>
                <p className="mt-1.5 text-sm text-ink-500">{faq.answer}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-ink-500">
            Still have questions?{" "}
            <Link href="/contact" className="font-semibold text-primary-600 hover:text-primary-700">
              Talk to our team
            </Link>
            .
          </p>
        </section>

        {/* CTA */}
        <section className="rounded-3xl bg-primary-600 px-6 py-10 text-center sm:px-10">
          <h2 className="text-2xl font-extrabold text-white">Ready to start earning?</h2>
          <p className="mx-auto mt-2 max-w-md text-primary-50">
            Create your free reseller account in minutes and start sharing products today.
          </p>
          <div className="mt-6 flex justify-center">
            <Button href="/register" variant="dark" size="lg">
              Create Free Account
            </Button>
          </div>
        </section>
      </Container>
    </div>
  );
}
