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
import RelatedProducts from "@/components/product-details/RelatedProducts";
import {
  formatCategoryLabel,
  getAllProductSlugs,
  getProductDetail,
} from "@/data/productDetails";
import { allProducts } from "@/data/products";
import { getRelatedProducts } from "@/lib/productDetail";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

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

  return {
    title: `${product.name} | Bitoron.bd`,
    description: product.description,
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

  return (
    <div className="py-8 sm:py-10">
      <Container className="flex flex-col gap-10 sm:gap-12">
        <Breadcrumb
          items={[
            { label: "Home", href: "/" },
            { label: "Products", href: "/products" },
            { label: product.name },
          ]}
        />

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
          <ProductGallery
            productName={product.name}
            gallery={product.gallery}
            discountPercent={product.discountPercent}
          />

          <div className="flex flex-col gap-6">
            <ProductMeta
              name={product.name}
              brand={product.brand}
              categoryLabel={categoryLabel}
              rating={product.rating}
              reviewCount={product.reviewCount}
              soldCount={product.soldCount}
            />

            <PurchasePanel product={product} />
          </div>
        </div>

        <div className="grid gap-10 lg:grid-cols-2 lg:gap-12">
          <ProductDescription description={product.description} />
          <ProductSpecifications specifications={product.specifications} />
        </div>

        <ProductReviews
          reviews={product.reviews}
          rating={product.rating}
          reviewCount={product.reviewCount}
        />

        <RelatedProducts products={relatedProducts} />
      </Container>
    </div>
  );
}
