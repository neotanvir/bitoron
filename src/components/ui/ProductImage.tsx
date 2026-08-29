import Image from "next/image";
import { cloudinaryDeliveryUrl } from "@/lib/media/cloudinaryTransform";

interface ProductImageProps {
  src: string;
  alt: string;
  /** Wrapper classes — set the aspect ratio / size here (the image fills it). */
  className?: string;
  sizes?: string;
  priority?: boolean;
  /** Applied to the image itself, e.g. hover transforms. */
  imageClassName?: string;
}

/**
 * Product artwork for listing/card contexts. Demo images are static SVGs
 * under `public/` (see `scripts/generate-demo-images.mjs`), so next/image's
 * optimiser is skipped — it rejects SVG by default and those files are
 * already tiny. For Cloudinary-hosted sources, the DELIVERY url is
 * transformed instead (f_auto/q_auto, card-limited width — see
 * cloudinaryTransform.ts); the stored URL/public id is never modified and
 * non-Cloudinary/SVG sources pass through untouched.
 */
export default function ProductImage({
  src,
  alt,
  className = "",
  sizes = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw",
  priority = false,
  imageClassName = "",
}: ProductImageProps) {
  return (
    <div className={`relative overflow-hidden bg-gray-50 ${className}`}>
      <Image
        src={cloudinaryDeliveryUrl(src, "card")}
        alt={alt}
        fill
        unoptimized
        sizes={sizes}
        priority={priority}
        className={`object-cover ${imageClassName}`}
      />
    </div>
  );
}
