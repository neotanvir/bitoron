import type { CatalogBrandSeed } from "./types";

/** Demo brand roster. Ids are stable and referenced by every product seed. */
export const catalogBrands: CatalogBrandSeed[] = [
  {
    id: "brand_auratech",
    name: "AuraTech",
    slug: "auratech",
    description: "Wearables and smart gadgets built for everyday use.",
  },
  {
    id: "brand_soundpro",
    name: "SoundPro",
    slug: "soundpro",
    description: "Affordable audio — earbuds, speakers, and headsets.",
  },
  {
    id: "brand_voltix",
    name: "Voltix",
    slug: "voltix",
    description: "Charging, power banks, and mobile accessories.",
  },
  {
    id: "brand_glowup",
    name: "GlowUp",
    slug: "glowup",
    description: "Skincare and colour cosmetics for South Asian skin tones.",
  },
  {
    id: "brand_herbique",
    name: "Herbique",
    slug: "herbique",
    description: "Herbal, paraben-free personal care.",
  },
  {
    id: "brand_chiccarry",
    name: "Chic Carry",
    slug: "chic-carry",
    description: "Bags, wallets, and leather goods.",
  },
  {
    id: "brand_urbanstep",
    name: "UrbanStep",
    slug: "urbanstep",
    description: "Footwear and casual wear for city life.",
  },
  {
    id: "brand_homeease",
    name: "HomeEase",
    slug: "homeease",
    description: "Cookware and small kitchen appliances.",
  },
  {
    id: "brand_nestwell",
    name: "NestWell",
    slug: "nestwell",
    description: "Home storage, textiles, and comfort.",
  },
  {
    id: "brand_vitacare",
    name: "VitaCare",
    slug: "vitacare",
    description: "Supplements and home health monitoring.",
  },
  {
    id: "brand_fitpro",
    name: "FitPro",
    slug: "fitpro",
    description: "Home gym, yoga, and training equipment.",
  },
  {
    id: "brand_kidjoy",
    name: "KidJoy",
    slug: "kidjoy",
    description: "Baby care, feeding, and toys.",
  },
  {
    id: "brand_paperplus",
    name: "PaperPlus",
    slug: "paperplus",
    description: "Notebooks, planners, and writing instruments.",
  },
  {
    id: "brand_autocare",
    name: "AutoCare",
    slug: "autocare",
    description: "Car cleaning, accessories, and roadside kit.",
  },
];

const nameById = new Map(catalogBrands.map((brand) => [brand.id, brand.name]));

export function brandNameFor(brandId: string): string {
  return nameById.get(brandId) ?? brandId;
}
