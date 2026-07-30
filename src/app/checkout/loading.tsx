import Skeleton from "@/components/ui/Skeleton";

/** Checkout loading skeleton. */
export default function CheckoutLoading() {
  return (
    <div className="py-8">
      <Skeleton className="mx-auto h-8 w-40 rounded-lg" />
      <div className="mx-auto mt-8 grid max-w-5xl gap-8 lg:grid-cols-[1fr_360px]">
        <Skeleton className="h-96 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  );
}
