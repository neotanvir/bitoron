import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Terms & Conditions | Bitoron.bd",
  description: "The terms and conditions governing use of the Bitoron.bd platform.",
};

const sections = [
  {
    heading: "1. Acceptance of terms",
    body: "By accessing or using Bitoron.bd, you agree to be bound by these Terms & Conditions. If you do not agree, please do not use the platform.",
  },
  {
    heading: "2. Reseller accounts",
    body: "Resellers are responsible for the accuracy of the information they provide and for all activity under their account. You set your own selling price and are responsible for communicating it to your customers.",
  },
  {
    heading: "3. Orders and fulfilment",
    body: "Bitoron sources, packs, and delivers products for orders placed through the platform. Product availability, pricing, and delivery timelines may change and are shown at the time of order.",
  },
  {
    heading: "4. Payments and profit",
    body: "Reseller profit is the difference between the selling price and Bitoron's catalog price, credited to your wallet after an order is delivered. Withdrawals are subject to the methods and limits shown in your wallet.",
  },
  {
    heading: "5. Prohibited use",
    body: "You may not use the platform for unlawful activity, misrepresent products, or engage in fraudulent orders. Bitoron may suspend accounts that violate these terms.",
  },
  {
    heading: "6. Changes to these terms",
    body: "We may update these terms from time to time. Continued use of the platform after changes take effect constitutes acceptance of the revised terms.",
  },
];

export default function TermsPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="Terms & Conditions"
        description="Last updated: 20 July 2026"
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Terms & Conditions" }]}
      />

      <Container className="mt-10">
        <div className="flex max-w-3xl flex-col gap-8">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-lg font-bold text-ink-900">{section.heading}</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{section.body}</p>
            </section>
          ))}
        </div>
      </Container>
    </div>
  );
}
