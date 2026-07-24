import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import PageHeader from "@/components/layout/PageHeader";
import { platformStats } from "@/data/home";

export const metadata: Metadata = {
  title: "About Us | Bitoron.bd",
  description:
    "Bitoron.bd helps anyone in Bangladesh start an online reselling business with zero investment. Learn about our mission and how we support resellers.",
};

export default function AboutPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="About Bitoron.bd"
        description="We're building the easiest way to start an online business in Bangladesh — no inventory, no upfront cost, no risk."
        breadcrumb={[{ label: "Home", href: "/" }, { label: "About Us" }]}
      />

      <Container className="mt-10 flex flex-col gap-12">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {platformStats.map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-gray-100 bg-white p-5">
              <p className="text-2xl font-extrabold text-primary-600">{stat.value}</p>
              <p className="mt-1 text-sm text-ink-500">{stat.label}</p>
            </div>
          ))}
        </section>

        <section aria-labelledby="mission-heading" className="max-w-3xl">
          <h2 id="mission-heading" className="text-xl font-bold text-ink-900">
            Our mission
          </h2>
          <div className="mt-4 flex flex-col gap-4 text-sm leading-relaxed text-ink-600">
            <p>
              Bitoron.bd exists to remove the barriers that keep people from starting an online
              business. Traditionally, reselling meant buying stock upfront, managing inventory, and
              handling packing and delivery. We take all of that on ourselves.
            </p>
            <p>
              Resellers browse a shared catalog, share products with their own audience at their
              chosen markup, and earn profit on every order — while Bitoron sources the products,
              packs them, and delivers nationwide. It&rsquo;s a genuine zero-investment path to
              income.
            </p>
            <p>
              Whether you&rsquo;re a student, a stay-at-home parent, or a full-time entrepreneur,
              Bitoron gives you the tools, catalog, and logistics to grow on your own terms.
            </p>
          </div>
        </section>

        <section className="rounded-3xl bg-gray-50 px-6 py-10 text-center sm:px-10">
          <h2 className="text-xl font-bold text-ink-900">Join thousands of resellers</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-500">
            Start your reselling journey with Bitoron today — it&rsquo;s completely free.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button href="/become-a-reseller">Become a Reseller</Button>
            <Button href="/contact" variant="secondary">
              Contact Us
            </Button>
          </div>
        </section>
      </Container>
    </div>
  );
}
