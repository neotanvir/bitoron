import Container from "@/components/ui/Container";
import { getHomepageStatsConfig } from "@/lib/homepage/cmsSettings";
import {
  Users,
  Package,
  ShoppingCart,
  TrendingUp,
  ShieldCheck,
  Headset,
  Truck,
  BadgeDollarSign,
  type LucideIcon,
} from "lucide-react";

const ICON_MAP: Record<string, LucideIcon> = {
  Users,
  Package,
  ShoppingCart,
  TrendingUp,
  ShieldCheck,
  Headset,
  Truck,
  BadgeDollarSign,
};

export default async function StatsBanner() {
  const config = await getHomepageStatsConfig();
  const activeStats = config.stats
    .filter((s) => s.enabled)
    .sort((a, b) => a.position - b.position);

  if (activeStats.length === 0) return null;

  return (
    <section className="bg-hero py-12 sm:py-14" aria-label="Platform statistics">
      <Container>
        <ul className="grid grid-cols-2 gap-y-8 text-center sm:grid-cols-5">
          {activeStats.map((stat) => {
            const IconComponent = ICON_MAP[stat.iconName || "Users"] || Users;
            return (
              <li key={stat.id} className="flex flex-col items-center gap-2">
                <IconComponent className="size-6 text-on-primary/80" aria-hidden="true" />
                <span className="text-2xl font-extrabold text-on-primary sm:text-3xl">
                  {stat.value}
                </span>
                <span className="text-xs font-medium text-on-primary/80 sm:text-sm">
                  {stat.title}
                </span>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
