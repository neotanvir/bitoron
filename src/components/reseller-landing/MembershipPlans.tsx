import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import { Check, Sparkles } from "lucide-react";
import { formatTaka } from "@/lib/format";
import { getMembershipPricingConfig } from "@/lib/reseller/membershipPricing";

interface PlanContent {
  name: string;
  price: number;
  period: string;
  billingNote: string;
  description: string;
  highlighted: boolean;
  badge: string;
  features: string[];
  ctaText: string;
  ctaHref: string;
}

export default async function MembershipPlans() {
  const pricing = await getMembershipPricingConfig();

  const plans: PlanContent[] = [
    {
      name: "Starter",
      price: pricing.starter.price,
      period: "/year",
      billingNote: "Billed annually",
      description: "Ideal for beginners starting their online business with zero capital.",
      highlighted: false,
      badge: "",
      features: [
        "Free Account Registration",
        "Access to 5,000+ Products",
        "Earn Profit on Every Order",
        "Personal Reseller Dashboard",
        "Digital Wallet & Instant Payouts",
        "Basic Marketing Materials",
      ],
      ctaText: "Choose Starter",
      ctaHref: "/register?role=reseller",
    },
    {
      name: "Premium",
      price: pricing.premium.price,
      period: "/year",
      billingNote: "Billed annually",
      description: "Build your personal brand with priority support and advanced sales tools.",
      highlighted: true,
      badge: "Most Popular",
      features: [
        "Everything in Starter, plus:",
        "Personal Brand Name Integration",
        "Logo on Marketing Materials",
        "Premium Marketing Assets & Templates",
        "Priority Customer Support",
        "Dedicated Account Manager",
        "Advanced Sales Analytics",
        "Exclusive Campaign Pricing",
        "Early Access to New High-Margin Imports",
      ],
      ctaText: "Choose Premium",
      ctaHref: "/register?role=reseller&plan=premium",
    },
  ];

  return (
    <section className="py-16 sm:py-20 bg-gray-50" aria-labelledby="membership-plans-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
            Transparent Pricing
          </span>
          <h2
            id="membership-plans-heading"
            className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl lg:text-4xl"
          >
            Membership Plans
          </h2>
          <p className="mt-3 text-sm text-ink-600 sm:text-base">
            Choose the perfect plan for your business goals. Upgrade or downgrade anytime.
          </p>
        </div>

        <div className="mt-14 grid gap-8 sm:grid-cols-2 sm:items-stretch max-w-3xl mx-auto">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`relative flex flex-col justify-between rounded-3xl bg-white p-8 shadow-sm interactive-card ${
                plan.highlighted
                  ? "border-2 border-primary-500 shadow-xl ring-4 ring-primary-500/10 sm:-translate-y-2"
                  : "border border-gray-200"
              }`}
            >
              {plan.badge && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-600 px-4 py-1 text-xs font-bold text-white shadow-md">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                    {plan.badge}
                  </span>
                </div>
              )}

              <div>
                <h3 className="text-xl font-bold text-ink-900">{plan.name}</h3>
                <p className="mt-1.5 text-xs text-ink-500">{plan.description}</p>

                <div className="mt-6 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold text-ink-900">{formatTaka(plan.price)}</span>
                  <span className="text-xs text-ink-500">{plan.period}</span>
                </div>
                {plan.billingNote && (
                  <p className="mt-1 text-xs font-medium text-ink-400">{plan.billingNote}</p>
                )}

                <div className="mt-8 border-t border-gray-100 pt-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-400">
                    Included Features
                  </p>
                  <ul className="mt-4 flex flex-col gap-3">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-xs text-ink-700 font-medium">
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-success-500/10 text-success-600">
                          <Check className="size-3" aria-hidden="true" />
                        </span>
                        {feat}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-gray-100">
                <Button
                  href={plan.ctaHref}
                  variant={plan.highlighted ? "primary" : "outline"}
                  className="w-full"
                >
                  {plan.ctaText}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
