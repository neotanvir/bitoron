import type { Metadata } from "next";
import { Heart } from "lucide-react";
import Container from "@/components/ui/Container";
import PageHeader from "@/components/layout/PageHeader";
import EmptyState from "@/components/ui/EmptyState";
import Button from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Wishlist | Bitoron.bd",
  description: "Products you've saved to your Bitoron.bd wishlist.",
};

export default function WishlistPage() {
  return (
    <div className="pb-16">
      <PageHeader
        title="My Wishlist"
        description="Save products you love and come back to them anytime."
        breadcrumb={[{ label: "Home", href: "/" }, { label: "Wishlist" }]}
      />

      <Container className="mt-10">
        <EmptyState
          icon={Heart}
          title="Your wishlist is empty"
          description="Tap the heart on any product to save it here for later."
          action={<Button href="/products">Browse Products</Button>}
        />
      </Container>
    </div>
  );
}
