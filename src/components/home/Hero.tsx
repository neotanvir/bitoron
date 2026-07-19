import { ChevronRight, PlayCircle, ShoppingBag, TrendingUp, Package } from "lucide-react";
import Container from "@/components/ui/Container";
import Button from "@/components/ui/Button";
import PlaceholderArt from "@/components/ui/PlaceholderArt";
import CategorySidebar from "@/components/layout/CategorySidebar";

function FloatingStatCard({
  icon: Icon,
  label,
  value,
  caption,
  className = "",
}: {
  icon: typeof TrendingUp;
  label: string;
  value: string;
  caption: string;
  className?: string;
}) {
  return (
    <div
      className={`absolute flex w-40 items-center gap-3 rounded-2xl border border-gray-100 bg-white p-3 shadow-lg sm:w-44 ${className}`}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-500/10 text-success-600">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] text-ink-400">{label}</span>
        <span className="block truncate text-sm font-bold text-ink-900">{value}</span>
        <span className="block text-[11px] text-ink-400">{caption}</span>
      </span>
    </div>
  );
}

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-primary-50 via-primary-50 to-white pb-28 pt-6 sm:pt-8 lg:pb-36">
      <Container>
        <div className="grid gap-8 lg:grid-cols-[272px_1fr] lg:items-start">
          <CategorySidebar className="hidden lg:block" />

          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-8">
            <div>
              <p className="mb-4 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary-600">
                Start Your Business Today
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </p>

              <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-ink-900 sm:text-5xl">
                Start Your Online Business{" "}
                <span className="text-primary-600">Without Inventory</span>
              </h1>

              <p className="mt-5 max-w-md text-ink-600">
                Thousands of products. Fast delivery. High profit. 100%
                trusted.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Button href="/become-a-reseller" size="lg">
                  Become a Reseller
                </Button>
                <Button href="/products" variant="secondary" size="lg">
                  Browse Products
                </Button>
              </div>

              <button
                type="button"
                className="mt-6 flex items-center gap-2 text-sm font-semibold text-ink-700 transition-colors hover:text-primary-600"
              >
                <PlayCircle className="size-9 text-primary-600" aria-hidden="true" />
                Watch Demo Video
              </button>
            </div>

            <div className="relative mx-auto w-full max-w-sm lg:max-w-none">
              <PlaceholderArt
                icon={ShoppingBag}
                tone="orange"
                className="aspect-[4/5] w-full rounded-3xl shadow-xl"
                iconClassName="size-20"
              />

              <FloatingStatCard
                icon={TrendingUp}
                label="Your Profit"
                value="৳ 25,000+"
                caption="This Month"
                className="-left-4 top-[38%] sm:-left-10"
              />
              <FloatingStatCard
                icon={Package}
                label="Total Orders"
                value="1,250+"
                caption="This Month"
                className="-right-2 top-6 sm:-right-6"
              />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
