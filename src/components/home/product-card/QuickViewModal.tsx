"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/admin/Modal";
import Button from "@/components/ui/Button";
import ProductImage from "@/components/ui/ProductImage";
import RatingStars from "@/components/ui/RatingStars";
import QuantitySelector from "@/components/ui/QuantitySelector";
import { useCart } from "@/components/cart/CartProvider";
import WishlistButton from "@/components/home/product-card/WishlistButton";
import { formatTaka } from "@/lib/format";
import { productDetailHref } from "@/components/home/ProductCard";
import type { Product } from "@/lib/types";

interface QuickViewModalProps {
  product: Product;
  onClose: () => void;
}

/**
 * Real Quick View modal — opens from the product card's "Quick View" action
 * without navigating to the PDP. Shows the image gallery, pricing, stock,
 * rating, a short descriptor, a quantity selector, and Add to Cart / Buy Now /
 * View Full Details actions. Reuses the shared cart provider and primitives.
 */
export default function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const router = useRouter();
  const { addItem, openCart } = useCart();
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const gallery = product.images.length > 0 ? product.images : [""];
  const activeSrc = gallery[activeImage] ?? gallery[0];

  function handleAddToCart() {
    addItem(product, quantity);
    openCart();
    onClose();
  }

  function handleBuyNow() {
    addItem(product, quantity);
    onClose();
    router.push("/checkout");
  }

  function handleViewDetails() {
    onClose();
    router.push(productDetailHref(product));
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={product.name}
      description={product.brand}
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
          <Button variant="secondary" onClick={handleViewDetails} className="sm:order-1">
            View Full Details
          </Button>
          <div className="flex flex-1 gap-2 sm:order-2 sm:flex-none">
            <Button variant="outline" onClick={handleAddToCart} disabled={!product.inStock}>
              Add to Cart
            </Button>
            <Button onClick={handleBuyNow} disabled={!product.inStock}>
              Buy Now
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 sm:grid-cols-2">
        {/* Gallery */}
        <div className="flex flex-col gap-3">
          <ProductImage
            src={activeSrc}
            alt={product.name}
            className="aspect-square w-full rounded-2xl border border-gray-100"
            sizes="(max-width: 640px) 100vw, 300px"
            priority
          />
          {gallery.length > 1 && (
            <ul className="grid grid-cols-4 gap-2">
              {gallery.map((src, index) => (
                <li key={src}>
                  <button
                    type="button"
                    onClick={() => setActiveImage(index)}
                    aria-pressed={index === activeImage}
                    aria-label={`Show image ${index + 1}`}
                    className={`block w-full overflow-hidden rounded-lg border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                      index === activeImage ? "border-primary-600" : "border-gray-100 hover:border-primary-200"
                    }`}
                  >
                    <ProductImage src={src} alt="" className="aspect-square w-full" sizes="80px" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Details */}
        <div className="flex flex-col gap-4">
          {/* Price & Wishlist */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-2xl font-extrabold text-ink-900">{formatTaka(product.price)}</span>
              {product.originalPrice > product.price && (
                <span className="text-sm text-ink-400 line-through">
                  {formatTaka(product.originalPrice)}
                </span>
              )}
              {product.discountPercent > 0 && (
                <span className="rounded-full bg-accent-500/10 px-2 py-0.5 text-xs font-bold text-accent-500">
                  -{product.discountPercent}%
                </span>
              )}
            </div>
            <WishlistButton productName={product.name} product={product} />
          </div>

          {/* Rating + sold */}
          <div className="flex items-center gap-2 text-sm text-ink-500">
            <RatingStars rating={product.rating} starClassName="size-4" />
            <span className="font-semibold text-ink-800">{product.rating.toFixed(1)}</span>
            <span>({product.reviewCount})</span>
            <span aria-hidden="true" className="text-ink-300">
              &bull;
            </span>
            <span>{product.soldCount} Sold</span>
          </div>

          {/* Stock */}
          <p
            className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
              product.inStock
                ? product.stock <= 10
                  ? "bg-accent-500/10 text-accent-500"
                  : "bg-success-500/10 text-success-600"
                : "bg-gray-100 text-ink-400"
            }`}
          >
            {!product.inStock
              ? "Out of Stock"
              : product.stock <= 10
                ? `Only ${product.stock} left`
                : "In Stock"}
          </p>

          {/* Short description (derived — Product has no long copy) */}
          <p className="text-sm leading-relaxed text-ink-600">
            {product.brand} · {product.soldCount}+ sold. Resell it and earn{" "}
            <span className="font-semibold text-success-600">{formatTaka(product.profit)}</span> per
            order — no inventory needed.
          </p>

          {/* Quantity */}
          <div className="mt-1">
            <QuantitySelector
              quantity={quantity}
              onChange={setQuantity}
              disabled={!product.inStock}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
