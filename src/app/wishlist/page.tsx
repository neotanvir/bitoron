import type { Metadata } from "next";
import Container from "@/components/ui/Container";
import PageHeader from "@/components/layout/PageHeader";
import WishlistView from "@/components/wishlist/WishlistView";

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
        <WishlistView />
      </Container>
    </div>
  );
}
