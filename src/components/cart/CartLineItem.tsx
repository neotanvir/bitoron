import Link from "next/link";
import { Trash2 } from "lucide-react";
import ProductImage from "@/components/ui/ProductImage";
import QuantitySelector from "@/components/ui/QuantitySelector";
import { formatTaka } from "@/lib/format";
import { CART_MAX_QUANTITY, CART_MIN_QUANTITY } from "@/lib/cart";
import type { CartItem } from "@/lib/cart";

import ResellerProfitPill from "@/components/ui/ResellerProfitPill";

interface CartLineItemProps {
  item: CartItem;
  onQuantityChange: (quantity: number) => void;
  onRemove: () => void;
  /** Compact layout for the slide-over drawer. */
  compact?: boolean;
  /** Closes the drawer when the product link is followed. */
  onNavigate?: () => void;
}

export default function CartLineItem({
  item,
  onQuantityChange,
  onRemove,
  compact = false,
  onNavigate,
}: CartLineItemProps) {
  const { product, quantity } = item;
  const lineTotal = product.price * quantity;

  return (
    <div className="flex gap-3 sm:gap-4">
      <Link
        href={`/products/${product.slug}`}
        onClick={onNavigate}
        className={`shrink-0 overflow-hidden rounded-xl border border-gray-100 ${
          compact ? "size-20" : "size-24 sm:size-28"
        }`}
      >
        <ProductImage
          src={product.image}
          alt={product.name}
          className="h-full w-full"
          sizes="112px"
        />
      </Link>

      <div className="flex flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">
              {product.brand}
            </p>
            <Link
              href={`/products/${product.slug}`}
              onClick={onNavigate}
              className="line-clamp-2 text-sm font-semibold text-ink-900 hover:text-primary-600"
            >
              {product.name}
            </Link>
            {product.variantLabel && (
              <span className="text-xs font-medium text-ink-500">{product.variantLabel}</span>
            )}
          </div>

          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${product.name} from cart`}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-400 transition-colors hover:bg-gray-50 hover:text-accent-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>

        <ResellerProfitPill profit={product.profit * quantity} className="mt-1" />

        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <QuantitySelector
            quantity={quantity}
            onChange={onQuantityChange}
            min={CART_MIN_QUANTITY}
            max={CART_MAX_QUANTITY}
            showLabel={false}
          />

          <div className="text-right">
            <p className="text-xs text-ink-400">
              {formatTaka(product.price)} × {quantity}
            </p>
            <p className="text-sm font-bold text-ink-900">{formatTaka(lineTotal)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
