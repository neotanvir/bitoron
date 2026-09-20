import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Container from "@/components/ui/Container";
import Breadcrumb from "@/components/ui/Breadcrumb";
import ProductGallery from "@/components/product-details/ProductGallery";
import ProductMeta from "@/components/product-details/ProductMeta";
import PurchasePanel from "@/components/product-details/PurchasePanel";
import ProductDescription from "@/components/product-details/ProductDescription";
import ProductSpecifications from "@/components/product-details/ProductSpecifications";
import ProductReviews from "@/components/product-details/ProductReviews";
import FaqAccordion from "@/components/product-details/FaqAccordion";
import ProductTabs from "@/components/product-details/ProductTabs";
import RelatedProducts from "@/components/product-details/RelatedProducts";
import ResellerKitSection from "@/components/product-details/ResellerKitSection";
import ReviewForm from "@/components/product-details/ReviewForm";
import { getViewerReviewStateAction } from "@/app/actions/reviewActions";
import VariantSelectionProvider from "@/components/product-details/VariantSelectionProvider";
import MobilePurchaseBar from "@/components/product-details/MobilePurchaseBar";
import ProductViewTracker from "@/components/product-details/ProductViewTracker";
import { storefrontProductService } from "@/lib/services/storefrontProductService";
import { tryGetAuthenticatedUser } from "@/lib/auth/serverAuth";
import { isResellerVisibleRole } from "@/lib/auth/resellerRoles";
import { getDeliveryCharges } from "@/lib/delivery/settings";
import { cache } from "react";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

export const revalidate = 0;

// Cached per (slug, viewer channel) so metadata generation and the page body
// share one query instead of two, without leaking a reseller-only product's
// data into a customer's cached response or vice versa.
const getCachedProductBySlug = cache((slug: string, viewerIsReseller: boolean) =>
  storefrontProductService.getProductBySlug(slug, viewerIsReseller),
);

const SITE_ORIGIN = process.env.NEXT_PUBLIC_SITE_URL ?? "https://bitoron.bd";

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const identity = await tryGetAuthenticatedUser();
  const viewerIsReseller = isResellerVisibleRole(identity?.roles ?? []);
  const product = await getCachedProductBySlug(slug, viewerIsReseller);

  if (!product) {
    return { title: "Product Not Found | Bitoron.bd" };
  }

  const title = `${product.name} | Bitoron.bd`;
  const description = (product.description || "").slice(0, 155).trim();

  return {
    metadataBase: new URL(SITE_ORIGIN),
    title,
    description,
  };
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;
  const identity = await tryGetAuthenticatedUser();
  const viewerIsReseller = isResellerVisibleRole(identity?.roles ?? []);
  const product = await getCachedProductBySlug(slug, viewerIsReseller);

  if (!product) {
    notFound();
  }

  // Canonical URL is always the slug — an old bookmark or shared link using
  // the raw id (or a stale slug) still resolves via getProductBySlug's id
  // fallback lookup, but should redirect to the real slug URL rather than
  // silently double-serving the page under two different paths.
  if (product.slug !== slug) {
    redirect(`/products/${product.slug}`);
  }

  const [relatedProducts, deliveryCharges, viewerReviewState] = await Promise.all([
    // Scoped query — same category first, topped up from other categories.
    // This used to load the entire catalog just to pick four cards.
    storefrontProductService.getRelatedProducts(product, viewerIsReseller),
    getDeliveryCharges(),
    // Resolved server-side so the form never decides authentication itself.
    getViewerReviewStateAction(product.id),
  ]);
  const categoryLabel = product.categorySlug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  const productUrl = `${SITE_ORIGIN}/products/${product.slug}`;

  // JSON-LD structured data for rich results.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image: product.gallery.map((image) => image.src),
    description: product.description,
    sku: product.sku,
    brand: { "@type": "Brand", name: product.brand },
    category: categoryLabel,
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: product.rating,
      reviewCount: product.reviewCount,
    },
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "BDT",
      price: product.price,
      availability: product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  return (
    <div className="py-6 pb-20 sm:py-8 sm:pb-8">
      {/* Structured data for search engines. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <Container className="flex flex-col gap-8 sm:gap-10 lg:gap-12">
        <Breadcrumb
          items={[
            { label: "Home", href: "/" },
            { label: "Products", href: "/products" },
            { label: product.name },
          ]}
        />

        {/* Gallery + sticky info panel. The provider shares the shopper's
            variant choice between the two columns so the gallery can lead with
            the selected variant's image. */}
        <VariantSelectionProvider groups={product.content.variants}>
          <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
            <ProductGallery
              productName={product.name}
              product={product}
              gallery={product.gallery}
              discountPercent={product.discountPercent}
            />

            <div className="lg:sticky lg:top-24 lg:self-start">
              <div className="flex flex-col gap-6">
                <ProductMeta
                  name={product.name}
                  brand={product.brand}
                  categoryLabel={categoryLabel}
                  rating={product.rating}
                  reviewCount={product.reviewCount}
                  soldCount={product.soldCount}
                />

                <PurchasePanel product={product} productUrl={productUrl} deliveryCharges={deliveryCharges} />
              </div>
            </div>
          </div>
        </VariantSelectionProvider>

        {/* Below the fold: tabs */}
        <ProductTabs
          tabs={[
            {
              id: "description",
              label: "Description",
              content: <ProductDescription description={product.description} />,
            },
            {
              id: "specifications",
              label: "Specifications",
              content: <ProductSpecifications specifications={product.specifications} />,
            },
            {
              id: "reviews",
              label: `Reviews (${product.reviewCount})`,
              content: (
                <ProductReviews
                  reviews={product.reviews}
                  rating={product.rating}
                  reviewCount={product.reviewCount}
                  reviewForm={
                    <ReviewForm
                      productId={product.id}
                      productSlug={product.slug}
                      signedIn={viewerReviewState.signedIn}
                      canReview={viewerReviewState.canReview}
                      alreadyReviewed={viewerReviewState.alreadyReviewed}
                    />
                  }
                />
              ),
            },
            {
              id: "faq",
              label: "FAQ",
              content: <FaqAccordion faqs={product.content.faqs} />,
            },
          ]}
        />

        {/* Reseller Kit — after the Description tabs, before Related Products.
            Renders nothing for customers (reseller/admin gated internally). */}
        <ResellerKitSection product={product} productUrl={productUrl} />

        {/* Related products */}
        <RelatedProducts products={relatedProducts} />

        {/* Recently viewed products */}
        <ProductViewTracker product={product} />
      </Container>

      {/* Sticky mobile purchase bar — larger touch targets, thumb access. */}
      <MobilePurchaseBar product={product} />
    </div>
  );
}
