import { Star } from "lucide-react";

interface RatingStarsProps {
  rating: number;
  className?: string;
  starClassName?: string;
}

export default function RatingStars({
  rating,
  className = "",
  starClassName = "size-4",
}: RatingStarsProps) {
  const clamped = Math.max(0, Math.min(5, rating));

  return (
    <span
      className={`relative inline-flex ${className}`}
      role="img"
      aria-label={`Rated ${clamped} out of 5 stars`}
    >
      <span className="flex text-gray-300">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className={starClassName} fill="currentColor" aria-hidden="true" />
        ))}
      </span>
      <span
        className="absolute inset-y-0 left-0 flex overflow-hidden text-primary-500"
        style={{ width: `${(clamped / 5) * 100}%` }}
      >
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className={starClassName} fill="currentColor" aria-hidden="true" />
        ))}
      </span>
    </span>
  );
}
