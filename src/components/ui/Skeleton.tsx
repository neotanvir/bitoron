interface SkeletonProps {
  className?: string;
}

/** Generic loading placeholder block — reuse to compose skeleton layouts for any async/streamed content. */
export default function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-gray-200 ${className}`}
    />
  );
}
