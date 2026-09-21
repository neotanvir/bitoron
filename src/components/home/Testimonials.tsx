import { Quote, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Container from "@/components/ui/Container";
import RatingStars from "@/components/ui/RatingStars";
import TestimonialControls from "@/components/home/TestimonialControls";
import { getTestimonialsConfig } from "@/lib/homepage/cmsSettings";

export default async function Testimonials({ title }: { title?: string }) {
  const scrollerId = "testimonials-scroller";
  const config = await getTestimonialsConfig();
  const activeTestimonials = config.testimonials
    .filter((t) => t.enabled)
    .sort((a, b) => a.position - b.position);

  if (activeTestimonials.length === 0) return null;

  return (
    <section className="py-14 sm:py-16" aria-labelledby="testimonials-heading">
      <Container>
        <h2
          id="testimonials-heading"
          className="text-center text-xl font-bold text-ink-900 sm:text-2xl"
        >
          {title ?? "What Our Partners & Customers Say"}
        </h2>

        <div className="relative mt-10">
          {/* No `scroll-smooth` here, deliberately. Combined with mandatory snap
              it turns the browser's initial snap alignment (the first card
              starts after the px-4 padding) into an animated scroll during
              first layout. Chrome treats that as a scroll and stops recording
              Largest Contentful Paint before the first paint, so the homepage
              reports NO LCP on mobile — where the cards overflow; on desktop
              they fit and no snap scroll happens. The arrow buttons stay smooth
              because TestimonialControls passes `behavior: "smooth"` to
              scrollBy explicitly, and touch swiping is unaffected by
              scroll-behavior. */}
          <ul
            id={scrollerId}
            className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-6 overflow-x-auto px-4 pb-2"
          >
            {activeTestimonials.map((testimonial) => {
              const initials = testimonial.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .substring(0, 2)
                .toUpperCase();

              return (
                <li
                  key={testimonial.id}
                  className="w-[85%] shrink-0 snap-start sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)]"
                >
                  <figure className="flex h-full flex-col rounded-2xl border border-gray-100 bg-white p-6 shadow-sm interactive-card">
                    <div className="flex items-center justify-between">
                      <Quote className="size-7 text-primary-200" aria-hidden="true" />
                      {testimonial.verified && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          <ShieldCheck className="size-3.5 text-emerald-600" aria-hidden="true" />
                          Verified
                        </span>
                      )}
                    </div>
                    <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-ink-600">
                      &ldquo;{testimonial.quote}&rdquo;
                    </blockquote>
                    <RatingStars rating={testimonial.rating} className="mt-4" starClassName="size-4" />
                    <figcaption className="mt-4 flex items-center gap-3">
                      {testimonial.avatarUrl ? (
                        <Image
                          src={testimonial.avatarUrl}
                          alt={testimonial.name}
                          width={44}
                          height={44}
                          unoptimized
                          className="size-11 shrink-0 rounded-full border border-gray-100 object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-100 text-sm font-bold text-primary-600"
                        >
                          {initials}
                        </span>
                      )}
                      <div>
                        <span className="block text-sm font-bold text-ink-900">
                          {testimonial.name}
                        </span>
                        <span className="block text-xs text-ink-500">{testimonial.role}</span>
                      </div>
                    </figcaption>
                  </figure>
                </li>
              );
            })}
          </ul>

          <TestimonialControls targetId={scrollerId} />
        </div>
      </Container>
    </section>
  );
}
