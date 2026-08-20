import FeatureStrip from "@/components/home/FeatureStrip";
import StatsBanner from "@/components/home/StatsBanner";
import HowItWorks from "@/components/home/HowItWorks";
import Testimonials from "@/components/home/Testimonials";
import CtaBanner from "@/components/home/CtaBanner";
import TrustBadges from "@/components/home/TrustBadges";
import {
  orderedGroupDefinitions,
  type HomepageSectionConfig,
} from "@/lib/homepage/sectionConfigSettings";

/**
 * The pre-existing homepage marketing sections, rendered after the hero, top
 * categories, product rails, and promotional banners. Kept in its own module
 * so the homepage can load it as a deferred chunk (see `app/page.tsx`),
 * deferring the JS cost of the heavier client sections until after first
 * paint. Section order and visibility come from the database-backed
 * `homepage_section_config` setting (BTR-011).
 */
export default function BelowTheFold({
  sectionConfig,
}: {
  sectionConfig: HomepageSectionConfig;
}) {
  const isEnabled = (id: string) => sectionConfig.sections[id]?.enabled !== false;
  const titleOf = (id: string) => sectionConfig.sections[id]?.title;

  return (
    <>
      {orderedGroupDefinitions(sectionConfig, "below").map((definition) => {
        if (!isEnabled(definition.id)) return null;
        switch (definition.id) {
          case "sec_feature_strip":
            return <FeatureStrip key={definition.id} />;
          case "sec_stats":
            return <StatsBanner key={definition.id} />;
          case "sec_how_it_works":
            return <HowItWorks key={definition.id} title={titleOf("sec_how_it_works")} />;
          case "sec_testimonials":
            return <Testimonials key={definition.id} title={titleOf("sec_testimonials")} />;
          case "sec_cta":
            return <CtaBanner key={definition.id} />;
          case "sec_trust_badges":
            return <TrustBadges key={definition.id} />;
          default:
            return null;
        }
      })}
    </>
  );
}
