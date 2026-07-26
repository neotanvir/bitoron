import type { Metadata } from "next";
import ResellerHero from "@/components/reseller-landing/ResellerHero";
import HowItWorksTimeline from "@/components/reseller-landing/HowItWorksTimeline";
import WhyChooseBitoron from "@/components/reseller-landing/WhyChooseBitoron";
import HowYouEarnFlow from "@/components/reseller-landing/HowYouEarnFlow";
import MembershipPlans from "@/components/reseller-landing/MembershipPlans";
import PackageComparisonTable from "@/components/reseller-landing/PackageComparisonTable";
import MarketingResources from "@/components/reseller-landing/MarketingResources";
import DashboardPreviewTabs from "@/components/reseller-landing/DashboardPreviewTabs";
import ResellerSuccessStories from "@/components/reseller-landing/ResellerSuccessStories";
import ResellerFaqAccordion from "@/components/reseller-landing/ResellerFaqAccordion";
import ResellerFinalCta from "@/components/reseller-landing/ResellerFinalCta";
import StickyMobileCta from "@/components/reseller-landing/StickyMobileCta";

export const metadata: Metadata = {
  title: "Start Your Business Without Inventory | Become a Reseller | Bitoron.bd",
  description:
    "Sell thousands of products with Bitoron.bd while we handle inventory, packaging, delivery, and customer support. Zero investment required.",
};

export default function BecomeAResellerPage() {
  return (
    <main className="min-h-screen bg-white">
      {/* Section 1: Hero */}
      <ResellerHero />

      {/* Section 2: How Bitoron Works Timeline */}
      <HowItWorksTimeline />

      {/* Section 3: Why Choose Bitoron */}
      <WhyChooseBitoron />

      {/* Section 4: How You Earn Flow */}
      <HowYouEarnFlow />

      {/* Section 5: Membership Plans */}
      <MembershipPlans />

      {/* Section 6: Package Comparison Table */}
      <PackageComparisonTable />

      {/* Section 7: Marketing Resources */}
      <MarketingResources />

      {/* Section 8: Reseller Dashboard Preview */}
      <DashboardPreviewTabs />

      {/* Section 9: Success Stories */}
      <ResellerSuccessStories />

      {/* Section 10: FAQ Accordion */}
      <ResellerFaqAccordion />

      {/* Section 11: Final CTA */}
      <ResellerFinalCta />

      {/* Sticky Mobile Conversion Bar */}
      <StickyMobileCta />
    </main>
  );
}
