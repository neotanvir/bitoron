import { ChevronRight } from "lucide-react";
import Container from "@/components/ui/Container";
import IconCircle from "@/components/ui/IconCircle";
import { howItWorksSteps } from "@/data/home";

export default function HowItWorks({ title }: { title?: string }) {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-24 bg-gray-50 py-14 sm:py-16"
      aria-labelledby="how-it-works-heading"
    >
      <Container>
        <h2
          id="how-it-works-heading"
          className="text-center text-xl font-bold text-ink-900 sm:text-2xl"
        >
          {title ?? "How It Works"}
        </h2>

        <ol className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-6">
          {howItWorksSteps.map((step, index) => (
            <li key={step.number} className="relative flex flex-col items-center px-2 text-center">
              <div className="relative">
                <IconCircle icon={step.icon} className="size-14" iconClassName="size-6" />
                <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-ink-900 text-[10px] font-bold text-white">
                  {index + 1}
                </span>
              </div>
              <h3 className="mt-4 text-sm font-bold text-ink-900">{step.title}</h3>
              <p className="mt-1 text-xs text-ink-500">{step.description}</p>

              {index < howItWorksSteps.length - 1 && (
                <ChevronRight
                  className="absolute -right-2 top-6 hidden size-4 text-primary-300 lg:block"
                  aria-hidden="true"
                />
              )}
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
