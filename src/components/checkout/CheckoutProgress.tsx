import { Check } from "lucide-react";

export interface CheckoutStep {
  id: string;
  label: string;
}

interface CheckoutProgressProps {
  steps: CheckoutStep[];
  currentIndex: number;
}

export default function CheckoutProgress({ steps, currentIndex }: CheckoutProgressProps) {
  return (
    <ol className="flex items-center">
      {steps.map((step, index) => {
        const isComplete = index < currentIndex;
        const isCurrent = index === currentIndex;
        const isLast = index === steps.length - 1;

        return (
          <li key={step.id} className="flex flex-1 items-center last:flex-none">
            <div className="flex items-center gap-2">
              <span
                aria-current={isCurrent ? "step" : undefined}
                className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors ${
                  isComplete
                    ? "bg-primary-600 text-white"
                    : isCurrent
                      ? "bg-primary-600 text-white"
                      : "bg-gray-100 text-ink-400"
                }`}
              >
                {isComplete ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={`text-sm font-semibold ${
                  isCurrent || isComplete ? "text-ink-900" : "text-ink-400"
                }`}
              >
                {step.label}
              </span>
            </div>

            {!isLast && (
              <span
                aria-hidden="true"
                className={`mx-3 h-px flex-1 ${isComplete ? "bg-primary-600" : "bg-gray-200"}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
