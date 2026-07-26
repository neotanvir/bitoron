import Container from "@/components/ui/Container";
import { ArrowRight, ShoppingCart, CheckCircle, PackageCheck, Coins, CreditCard } from "lucide-react";

const flowSteps = [
  {
    step: 1,
    title: "Customer Orders",
    description: "Customer orders from your page or shared product link.",
    icon: ShoppingCart,
  },
  {
    step: 2,
    title: "Order Confirmed",
    description: "You confirm delivery details on your Bitoron portal.",
    icon: CheckCircle,
  },
  {
    step: 3,
    title: "Delivered Successfully",
    description: "Our courier delivers the package and collects cash.",
    icon: PackageCheck,
  },
  {
    step: 4,
    title: "Commission Added",
    description: "Your profit margin is credited to your wallet balance.",
    icon: Coins,
  },
  {
    step: 5,
    title: "Withdraw Anytime",
    description: "Transfer earnings directly to bKash, Nagad, or Bank.",
    icon: CreditCard,
  },
];

export default function HowYouEarnFlow() {
  return (
    <section className="py-16 sm:py-20 bg-gradient-to-br from-ink-950 via-ink-900 to-primary-950 text-white" aria-labelledby="how-you-earn-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-400">
            Earning Workflow
          </span>
          <h2
            id="how-you-earn-heading"
            className="mt-2 text-2xl font-extrabold text-white sm:text-3xl lg:text-4xl"
          >
            How You Earn
          </h2>
          <p className="mt-3 text-sm text-ink-300 sm:text-base">
            Transparent commission settlement from customer order to your bank account.
          </p>
        </div>

        {/* Visual Flow Cards */}
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {flowSteps.map((item, index) => (
            <div key={item.step} className="relative flex flex-col justify-between rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary-500/20 text-primary-400">
                    <item.icon className="size-5" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-bold text-primary-400">Step {item.step}</span>
                </div>
                <h3 className="mt-4 text-base font-bold text-white">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-300">{item.description}</p>
              </div>

              {index < flowSteps.length - 1 && (
                <div className="hidden lg:block absolute -right-3 top-1/2 -translate-y-1/2 z-10 text-primary-400">
                  <ArrowRight className="size-5" aria-hidden="true" />
                </div>
              )}
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
