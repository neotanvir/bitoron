import Skeleton from "@/components/ui/Skeleton";

/** Categories loading skeleton. */
export default function CategoriesLoading() {
  return (
    <div className="py-8">
      <Skeleton className="mx-auto h-8 w-48 rounded-lg" />
      <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
