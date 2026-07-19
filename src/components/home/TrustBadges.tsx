import Container from "@/components/ui/Container";
import { trustBadges } from "@/data/home";

export default function TrustBadges() {
  return (
    <section className="border-t border-gray-100 py-10" aria-label="Trust and service guarantees">
      <Container>
        <ul className="grid grid-cols-2 gap-y-8 sm:grid-cols-4">
          {trustBadges.map((badge) => (
            <li key={badge.title} className="flex flex-col items-center gap-2 text-center sm:flex-row sm:text-left">
              <badge.icon className="size-7 shrink-0 text-primary-600" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-ink-900">{badge.title}</p>
                <p className="text-xs text-ink-500">{badge.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
