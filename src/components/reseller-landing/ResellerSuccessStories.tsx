import Container from "@/components/ui/Container";
import RatingStars from "@/components/ui/RatingStars";
import { Quote, CheckCircle2 } from "lucide-react";
import { testimonials } from "@/data/home";

export default function ResellerSuccessStories() {
  return (
    <section className="py-16 sm:py-20 bg-gray-50/50" aria-labelledby="success-stories-heading">
      <Container>
        <div className="text-center max-w-2xl mx-auto">
          <span className="text-xs font-bold uppercase tracking-wider text-primary-600">
            Real Reseller Proof
          </span>
          <h2
            id="success-stories-heading"
            className="mt-2 text-2xl font-extrabold text-ink-900 sm:text-3xl lg:text-4xl"
          >
            Success Stories
          </h2>
          <p className="mt-3 text-sm text-ink-600 sm:text-base">
            Hear from entrepreneurs across Bangladesh building financial independence with Bitoron.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {testimonials.map((item) => (
            <div
              key={item.name}
              className="flex flex-col justify-between rounded-2xl border border-gray-200/80 bg-white p-6 shadow-sm transition-all hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <Quote className="size-8 text-primary-200" aria-hidden="true" />
                  <RatingStars rating={item.rating} starClassName="size-4" />
                </div>
                <p className="mt-4 text-sm leading-relaxed text-ink-700 italic">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>

              <div className="mt-6 border-t border-gray-100 pt-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex size-11 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-700">
                    {item.initials}
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-ink-900">{item.name}</h3>
                    <span className="text-xs text-ink-500 font-medium">{item.role}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 text-xs font-bold text-success-600">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Verified
                </div>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
