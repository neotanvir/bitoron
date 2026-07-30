import Skeleton from "@/components/ui/Skeleton";

/** Cart loading skeleton. */
export default function CartLoading() {
  return (
    <div className="py-8">
      <Skeleton className="mx-auto h-8 w-32 rounded-lg" />
      <Skeleton className="mx-auto mt-4 h-4 w-48 rounded" />
      <div className="mx-auto mt-8 max-w-4xl">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="mt-4 h-24 w-full rounded-2xl" />
      </div>
    </div>
  );
}
