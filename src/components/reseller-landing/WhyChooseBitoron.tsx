import Container from "@/components/ui/Container";
import {
  Boxes,
  PiggyBank,
  ShoppingBag,
  Truck,
  Banknote,
  Zap,
  LayoutDashboard,
  FolderKanban,
  Headphones,
  CheckCircle2,
} from "lucide-react";

const features = [
  {
    title: "Zero Inventory",
    description: "Never worry about storage, warehousing, or unsold stock.",
    icon: Boxes,
  },
  {
    title: "No Investment",
    description: "Start completely free without paying any upfront capital.",
    icon: PiggyBank,
  },
  {
    title: "Thousands of Products",
    description: "Access high-demand electronics, fashion & daily essentials.",
    icon: ShoppingBag,
  },
  {
    title: "Nationwide Delivery",
    description: "Fast doorstep delivery across all 64 districts in Bangladesh.",
    icon: Truck,
  },
  {
    title: "Cash on Delivery",
    description: "Customers pay cash upon receiving their package safely.",
    icon: Banknote,
  },
  {
    title: "Automatic Commission",
    description: "Earnings are automatically calculated & settled per delivery.",
    icon: Zap,
  },
  {
    title: "Personal Dashboard",
    description: "Track sales, orders, commissions & customer stats in real-time.",
    icon: LayoutDashboard,
  },
  {
    title: "Marketing Resources",
    description: "Pre-made banners, captions, and videos ready to post.",
    icon: FolderKanban,
  },
  {
    title: "Dedicated Support",
    description: "1-on-1 reseller account manager assistance via phone & chat.",
    icon: Headphones,
  },
];

export default function WhyChooseBitoron() {
  return (
    <section className="py-16 sm:py-20 bg-white" aria-labelledby="why-choose-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
            Unbeatable Benefits
          </span>
          <h2
            id="why-choose-heading"
            className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl lg:text-4xl"
          >
            Why Choose Bitoron
          </h2>
          <p className="mt-3 text-sm text-ink-600 sm:text-base">
            Everything you need to build a profitable e-commerce business without financial risk.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-4 rounded-2xl border border-gray-100 bg-gray-50/60 p-5 transition-all hover:bg-white hover:border-primary-200 hover:shadow-md"
            >
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-600">
                <item.icon className="size-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-success-600" aria-hidden="true" />
                  <h3 className="font-bold text-ink-900">{item.title}</h3>
                </div>
                <p className="mt-1 text-sm text-ink-600 leading-relaxed">{item.description}</p>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
