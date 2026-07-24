import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import PageHeader from "@/components/layout/PageHeader";

export const metadata: Metadata = {
  title: "Privacy Policy | Bitoron.bd",
  description: "How Bitoron.bd collects, uses, and protects your personal information.",
};

const sections = [
  {
    heading: "1. Information we collect",
    body: "We collect information you provide when you create an account or place an order — such as your name, email, phone number, and delivery address — as well as basic usage data to operate and improve the platform.",
  },
  {
    heading: "2. How we use your information",
    body: "We use your information to process orders, deliver products, credit reseller profit, provide support, and keep your account secure. We do not sell your personal information.",
  },
  {
    heading: "3. Sharing with delivery partners",
    body: "To fulfil orders, we share the delivery details necessary for courier partners to complete the delivery. These partners are only given the information required for that purpose.",
  },
  {
    heading: "4. Data retention",
    body: "We retain your information for as long as your account is active or as needed to provide services, comply with legal obligations, and resolve disputes.",
  },
  {
    heading: "5. Your choices",
    body: "You can review and update your account information at any time. You may request deletion of your account, subject to any records we are required to keep by law.",
  },
  {
    heading: "6. Contact",
    body: "For any privacy questions, contact us at support@bitoron.bd.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="Privacy Policy"
        description="Last updated: 20 July 2026"
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Privacy Policy" }]}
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
