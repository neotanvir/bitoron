import Container from "@/components/ui/Container";
import {
  UserPlus,
  Search,
  Share2,
  ShoppingBag,
  Truck,
  Wallet,
} from "lucide-react";

const steps = [
  {
    step: "01",
    title: "Register",
    description: "Create your free Bitoron reseller account in less than 60 seconds.",
    icon: UserPlus,
  },
  {
    step: "02",
    title: "Browse Products",
    description: "Explore 5,000+ trending electronics, fashion, beauty & home items.",
    icon: Search,
  },
  {
    step: "03",
    title: "Share Products",
    description: "Share product photos & details on Facebook, WhatsApp & Instagram.",
    icon: Share2,
  },
  {
    step: "04",
    title: "Receive Orders",
    description: "Collect customer delivery info and place the order on Bitoron.",
    icon: ShoppingBag,
  },
  {
    step: "05",
    title: "We Deliver",
    description: "We pack, ship, and collect Cash on Delivery across 64 districts.",
    icon: Truck,
  },
  {
    step: "06",
    title: "Earn Commission",
    description: "Your profit is instantly credited to your wallet upon delivery.",
    icon: Wallet,
  },
];

export default function HowItWorksTimeline() {
  return (
    <section className="py-16 sm:py-20 bg-gray-50/50" aria-labelledby="how-it-works-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
            Simple 6-Step Process
          </span>
          <h2
            id="how-it-works-heading"
            className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl lg:text-4xl"
          >
            How Bitoron Works
          </h2>
          <p className="mt-3 text-sm text-ink-600 sm:text-base">
            Zero technical experience required. Start reselling from your smartphone today.
          </p>
        </div>

        {/* 6-step grid */}
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map((item) => (
            <div
              key={item.step}
              className="group relative flex flex-col justify-between rounded-2xl border border-gray-100 bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-primary-200 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex size-12 items-center justify-center rounded-xl bg-primary-50 text-primary-600 transition-colors group-hover:bg-primary-600 group-hover:text-white">
                    <item.icon className="size-6" aria-hidden="true" />
                  </div>
                  <span className="text-2xl font-black text-gray-200 group-hover:text-primary-200 transition-colors">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-bold text-ink-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{item.description}</p>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
