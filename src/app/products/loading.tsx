import Container from "@/components/ui/Container";
import ProductGridSkeleton from "@/components/products/ProductGridSkeleton";
import Skeleton from "@/components/ui/Skeleton";

export default function ProductsLoading() {
  return (
    <div className="py-8 sm:py-10">
      <Container className="flex flex-col gap-6">
        <Skeleton className="h-4 w-40" />

        <div className="flex flex-col gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-full max-w-lg" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
          <div className="hidden lg:block">
            <Skeleton className="h-[520px] w-full rounded-2xl" />
          </div>
          <div className="flex flex-col gap-5">
            <Skeleton className="h-14 w-full rounded-2xl" />
            <ProductGridSkeleton count={8} />
          </div>
        </div>
      </Container>
    </div>
  );
}
