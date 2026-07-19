import Container from "@/components/ui/Container";
import { platformStats } from "@/data/home";

export default function StatsBanner() {
  return (
    <section className="bg-primary-600 py-12 sm:py-14" aria-label="Platform statistics">
      <Container>
        <ul className="grid grid-cols-2 gap-y-8 text-center sm:grid-cols-5">
          {platformStats.map((stat) => (
            <li key={stat.label} className="flex flex-col items-center gap-2">
              <stat.icon className="size-6 text-white/80" aria-hidden="true" />
              <span className="text-2xl font-extrabold text-white sm:text-3xl">
                {stat.value}
              </span>
              <span className="text-xs font-medium text-white/80 sm:text-sm">
                {stat.label}
              </span>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
