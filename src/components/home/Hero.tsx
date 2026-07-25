import Container from "@/components/ui/Container";
import CategorySidebar from "@/components/layout/CategorySidebar";
import HeroCarousel from "@/components/home/HeroCarousel";
import BannerNoInventory from "@/components/home/banners/BannerNoInventory";
import BannerCatalog from "@/components/home/banners/BannerCatalog";
import BannerProfit from "@/components/home/banners/BannerProfit";
import BannerNetwork from "@/components/home/banners/BannerNetwork";

/**
 * Homepage hero. Preserves the existing two-column layout — the Categories
 * Sidebar on the left and a promotional space on the right — rendering the
 * premium banner carousel. Banners are self-contained designed components
 * (no stock photos); a future admin-managed image flow can use the carousel's
 * `slides` prop instead without touching this layout.
 */
export default function Hero() {
  return (
    <section className="bg-gradient-to-b from-primary-50 via-primary-50 to-white pb-6 pt-6 sm:pt-8">
      <Container>
        <div className="grid gap-4 lg:grid-cols-[272px_1fr] lg:items-start">
          <CategorySidebar className="hidden lg:block" />
          <HeroCarousel
            banners={[
              { id: "no-inventory", node: <BannerNoInventory /> },
              { id: "catalog", node: <BannerCatalog /> },
              { id: "profit", node: <BannerProfit /> },
              { id: "network", node: <BannerNetwork /> },
            ]}
          />
        </div>
      </Container>
    </section>
  );
}
