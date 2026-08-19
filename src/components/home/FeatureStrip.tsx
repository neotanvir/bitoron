import Container from "@/components/ui/Container";
import IconCircle from "@/components/ui/IconCircle";
import { featureHighlights } from "@/data/home";

export default function FeatureStrip() {
  return (
    <section className="my-10 sm:my-14" aria-label="Platform Highlights">
      <Container>
        <div className="grid grid-cols-2 gap-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:grid-cols-3 lg:grid-cols-5 lg:p-8">
          {featureHighlights.map((feature) => (
            <div key={feature.title} className="flex items-center gap-3">
              <IconCircle
                icon={feature.icon}
                className="size-11 shrink-0"
                iconClassName="size-5"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink-900">
                  {feature.title}
                </p>
                <p className="truncate text-xs text-ink-500">
                  {feature.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
