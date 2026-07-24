import type { Metadata } from "next";
import { Newspaper } from "lucide-react";
import Container from "@/components/ui/Container";
import PageHeader from "@/components/layout/PageHeader";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Blog | Bitoron.bd",
  description:
    "Reselling tips, product guides, and Bitoron.bd news. Fresh articles are on the way.",
};

export default function BlogPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="Bitoron Blog"
        description="Reselling tips, product guides, and platform updates."
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Blog" }]}
      />

      <Container className="mt-10">
        <EmptyState
          icon={Newspaper}
          title="No articles yet"
          description="We're preparing guides to help you sell more and grow your reseller business. Check back soon."
          action={<Button href="/become-a-reseller">Start Reselling</Button>}
        />
      </Container>
    </div>
  );
}
