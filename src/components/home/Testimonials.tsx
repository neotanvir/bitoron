import { Quote } from "lucide-react";
import Container from "@/components/ui/Container";
import RatingStars from "@/components/ui/RatingStars";
import TestimonialControls from "@/components/home/TestimonialControls";
import { testimonials } from "@/data/home";

export default function Testimonials() {
  const scrollerId = "testimonials-scroller";

  return (
    <section className="py-14 sm:py-16" aria-labelledby="testimonials-heading">
      <Container>
        <h2
          id="testimonials-heading"
          className="text-center text-xl font-bold text-ink-900 sm:text-2xl"
        >
          What Our Resellers Say
        </h2>

        <div className="relative mt-10">
          <ul
            id={scrollerId}
            className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-4 pb-2"
          >
            {testimonials.map((testimonial) => (
              <li
                key={testimonial.name}
                className="w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)]"
              >
                <figure className="flex h-full flex-col rounded-2xl border border-gray-100 bg-white p-6 shadow-sm interactive-card">
                  <Quote className="size-7 text-primary-200" aria-hidden="true" />
                  <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-ink-600">
                    &ldquo;{testimonial.quote}&rdquo;
                  </blockquote>
                  <RatingStars rating={testimonial.rating} className="mt-4" starClassName="size-4" />
                  <figcaption className="mt-4 flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-600"
                    >
                      {testimonial.initials}
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-ink-900">
                        {testimonial.name}
                      </span>
                      <span className="block text-xs text-ink-500">{testimonial.role}</span>
                    </span>
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>

          <TestimonialControls targetId={scrollerId} />
        </div>
      </Container>
    </section>
  );
}
