"use client";

import { useState } from "react";
import { Package } from "lucide-react";
import PlaceholderArt from "@/components/ui/PlaceholderArt";
import WishlistButton from "@/components/home/product-card/WishlistButton";
import type { GalleryImage } from "@/lib/productDetail";

interface ProductGalleryProps {
  productName: string;
  gallery: GalleryImage[];
  discountPercent: number;
}

export default function ProductGallery({
  productName,
  gallery,
  discountPercent,
}: ProductGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const activeImage = gallery[activeIndex] ?? gallery[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-2xl border border-gray-100 bg-white">
        <PlaceholderArt
          icon={Package}
          tone={activeImage.tone}
          className="aspect-square w-full"
          iconClassName="size-20"
        />

        {discountPercent > 0 && (
          <span className="absolute left-4 top-4 rounded-full bg-accent-500 px-2.5 py-1 text-xs font-bold text-white">
            -{discountPercent}%
          </span>
        )}

        <WishlistButton productName={productName} />
      </div>

      {gallery.length > 1 && (
        <ul className="grid grid-cols-4 gap-3" aria-label={`${productName} images`}>
          {gallery.map((image, index) => {
            const isActive = index === activeIndex;
            return (
              <li key={image.id}>
                <button
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-pressed={isActive}
                  aria-label={`Show image ${index + 1} of ${gallery.length}`}
                  className={`block w-full overflow-hidden rounded-xl border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                    isActive
                      ? "border-primary-600"
                      : "border-gray-100 hover:border-primary-200"
                  }`}
                >
                  <PlaceholderArt
                    icon={Package}
                    tone={image.tone}
                    className="aspect-square w-full"
                    iconClassName="size-6"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
