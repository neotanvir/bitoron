import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
import ResellerKitPanel from "@/components/product-details/ResellerKitPanel";
import ResellerOnly from "@/components/product-details/ResellerOnly";
import MobilePurchaseBar from "@/components/product-details/MobilePurchaseBar";
import ProductViewTracker from "@/components/product-details/ProductViewTracker";
import {
  formatCategoryLabel,
  getAllProductSlugs,
  getProductDetail,
} from "@/data/productDetails";
import { allProducts } from "@/data/products";
import { getRelatedProducts } from "@/lib/productDetail";
import { formatTaka } from "@/lib/format";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

/** Site origin used for canonical URLs and JSON-LD. */
const SITE_ORIGIN =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://bitoron.bd";

export function generateStaticParams() {
  return getAllProductSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = getProductDetail(slug);

  if (!product) {
    return { title: "Product Not Found | Bitoron.bd" };
  }

  const url = `${SITE_ORIGIN}/products/${product.id}`;
  const categoryLabel = formatCategoryLabel(product.categorySlug);
  const images = product.gallery.map((image) => image.src);

  const title = `${product.name} — ${formatTaka(product.price)} | Bitoron.bd`;
  const description = `${product.description.slice(0, 155).trim()}…`;

  return {
    metadataBase: new URL(SITE_ORIGIN),
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      title,
      description,
      url,
      siteName: "Bitoron.bd",
      images: images.map((src) => ({
        url: src,
        width: 800,
        height: 800,
        alt: product.name,
      })),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images,
    },
    other: { "product:category": categoryLabel },
  };
}

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { slug } = await params;
  const product = getProductDetail(slug);

  if (!product) {
    notFound();
  }

  const categoryLabel = formatCategoryLabel(product.categorySlug);
  const relatedProducts = getRelatedProducts(allProducts, product);
  const productUrl = `${SITE_ORIGIN}/products/${product.id}`;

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

        {/* Gallery + sticky info panel */}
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

              <PurchasePanel product={product} productUrl={productUrl} />
            </div>
          </div>
        </div>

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

        {/* Reseller kit — hidden from guests and retail customers */}
        <ResellerOnly>
          <ResellerKitPanel
            product={product}
            productUrl={productUrl}
            commissionPercent={product.content.reseller.commissionPercent}
            suggestedPrice={product.content.reseller.suggestedPrice}
            facebookCaption={product.content.reseller.facebookCaption}
            marketingAssets={product.content.reseller.marketingAssets}
          />
        </ResellerOnly>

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
