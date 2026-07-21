import Image from "next/image";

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
 * Product artwork. Demo images are static SVGs under `public/` (see
 * `scripts/generate-demo-images.mjs`), so optimisation is skipped —
 * `next/image`'s optimiser rejects SVG by default and these files are already
 * a couple of kilobytes each.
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
        src={src}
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
