/**
 * Pure rules for manually curated homepage product rails.
 *
 * Kept free of Prisma and React so the membership, priority and cap rules can
 * be unit tested without a database or a rendered page. The server actions in
 * `app/actions/admin/homepagePlacementActions.ts` and the storefront reader
 * both apply these same functions, so admin and storefront cannot disagree.
 */

/** The three manually curated rails. New Arrival is automatic and absent by design. */
export const MANUAL_HOMEPAGE_SECTIONS = ["TRENDING", "FEATURED", "BEST_SELLING"] as const;
export type ManualHomepageSection = (typeof MANUAL_HOMEPAGE_SECTIONS)[number];

/** Hard cap for every homepage product rail, manual and automatic alike. */
export const HOMEPAGE_SECTION_MAX_PRODUCTS = 10;
/** Default product count for a rail with no explicit admin configuration. */
export const HOMEPAGE_SECTION_DEFAULT_PRODUCTS = 10;

export const PRIORITY_MIN = 1;
export const PRIORITY_MAX = 999;
export const DEFAULT_PRIORITY = 1;

export interface PlacementRow {
  productId: string;
  section: ManualHomepageSection;
  priority: number;
  /** Tiebreakers for duplicate priorities — both come straight from the row. */
  createdAt: Date;
  id: string;
}

export type PriorityValidation =
  | { ok: true; value: number }
  | { ok: false; error: string };

/**
 * Validates and normalises a priority supplied by the admin form.
 *
 * Accepts a numeric string (form inputs submit strings) and an empty value,
 * which means "use the default" rather than being an error — an admin ticking a
 * section without typing a number is a normal action, not a mistake.
 */
export function validatePriority(raw: unknown): PriorityValidation {
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) {
    return { ok: true, value: DEFAULT_PRIORITY };
  }
  const value = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isInteger(value)) {
    return { ok: false, error: "Priority must be a whole number." };
  }
  if (value < PRIORITY_MIN || value > PRIORITY_MAX) {
    return { ok: false, error: `Priority must be between ${PRIORITY_MIN} and ${PRIORITY_MAX}.` };
  }
  return { ok: true, value };
}

/**
 * Deterministic ordering within a section: priority ascending, then oldest
 * placement first, then id.
 *
 * Duplicate priorities are permitted — forcing uniqueness would make routine
 * edits fail — so the createdAt/id tiebreak guarantees a stable, reproducible
 * order rather than leaving it to database row order.
 */
export function comparePlacements(a: PlacementRow, b: PlacementRow): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  const at = a.createdAt.getTime();
  const bt = b.createdAt.getTime();
  if (at !== bt) return at - bt;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Orders one section's placements and applies the cap.
 *
 * `limit` is clamped to [0, HOMEPAGE_SECTION_MAX_PRODUCTS]: an admin-configured
 * count can shrink a rail but never raise it above the hard maximum.
 */
export function orderPlacements(
  rows: PlacementRow[],
  limit: number = HOMEPAGE_SECTION_DEFAULT_PRODUCTS,
): PlacementRow[] {
  const cap = Math.max(0, Math.min(HOMEPAGE_SECTION_MAX_PRODUCTS, Math.floor(limit)));
  return [...rows].sort(comparePlacements).slice(0, cap);
}

/** Normalises an admin-configured product count to the allowed range. */
export function normalizeProductCount(raw: unknown): number {
  const value = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(value)) return HOMEPAGE_SECTION_DEFAULT_PRODUCTS;
  return Math.max(1, Math.min(HOMEPAGE_SECTION_MAX_PRODUCTS, Math.floor(value)));
}

export interface PlacementSelection {
  section: ManualHomepageSection;
  /** Ticked in the product form. */
  enabled: boolean;
  /** Raw priority from the form; validated by validatePriority. */
  priority?: unknown;
}

export type PlacementPlanResult =
  | { ok: true; upserts: Array<{ section: ManualHomepageSection; priority: number }>; removals: ManualHomepageSection[] }
  | { ok: false; error: string };

/**
 * Turns the product form's three checkbox/priority pairs into an explicit plan.
 *
 * Every section is decided independently: a section the admin left unticked is
 * removed, and nothing about one section's outcome depends on another's. That
 * independence is what keeps "remove from Trending" from disturbing Featured.
 */
export function buildPlacementPlan(selections: PlacementSelection[]): PlacementPlanResult {
  const upserts: Array<{ section: ManualHomepageSection; priority: number }> = [];
  const removals: ManualHomepageSection[] = [];

  for (const section of MANUAL_HOMEPAGE_SECTIONS) {
    const selection = selections.find((s) => s.section === section);
    if (!selection || !selection.enabled) {
      removals.push(section);
      continue;
    }
    const validation = validatePriority(selection.priority);
    if (!validation.ok) {
      return { ok: false, error: `${sectionLabel(section)}: ${validation.error}` };
    }
    upserts.push({ section, priority: validation.value });
  }

  return { ok: true, upserts, removals };
}

/** Human label for a section, used in validation messages and the admin UI. */
export function sectionLabel(section: ManualHomepageSection): string {
  switch (section) {
    case "TRENDING":
      return "Trending Products";
    case "FEATURED":
      return "Featured Products";
    case "BEST_SELLING":
      return "Best Selling";
  }
}
