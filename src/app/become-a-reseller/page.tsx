import type { Metadata } from "next";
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
