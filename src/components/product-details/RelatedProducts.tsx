import SectionHeading from "@/components/ui/SectionHeading";
import ProductCard from "@/components/home/ProductCard";
import type { Product } from "@/lib/types";

interface RelatedProductsProps {
  products: Product[];
}

export default function RelatedProducts({ products }: RelatedProductsProps) {
  if (products.length === 0) return null;

  return (
    <section aria-labelledby="related-products-heading">
      <SectionHeading title="Related Products" className="mb-6" />

      <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} showDetails className="h-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}
