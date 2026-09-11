"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { initialVariantSelections } from "@/lib/productDetail";
import type { VariantGroup } from "@/lib/productDetail";

interface VariantSelectionValue {
  /** Current option id per group. Empty for a group the shopper hasn't touched. */
  selections: Record<string, string>;
  setSelections: (next: Record<string, string>) => void;
  groups: VariantGroup[];
}

const VariantSelectionContext = createContext<VariantSelectionValue | null>(null);

/**
 * Shares the shopper's variant choice between the gallery (left column) and the
 * purchase panel (right column), which are siblings rather than parent/child.
 *
 * The page already had a module-level Map for publishing to MobilePurchaseBar,
 * but that is deliberately non-reactive — the gallery has to re-render when the
 * selection changes, so this needs real React state.
 *
 * Seeded from `initialVariantSelections`, so a product with a default variant
 * opens on that variant. A product without one seeds to `{}` and every consumer
 * keeps its existing first-option fallback.
 */
export default function VariantSelectionProvider({
  groups,
  children,
}: {
  groups: VariantGroup[];
  children: React.ReactNode;
}) {
  const [selections, setSelections] = useState<Record<string, string>>(() =>
    initialVariantSelections(groups),
  );

  const value = useMemo(
    () => ({ selections, setSelections, groups }),
    [selections, groups],
  );

  return <VariantSelectionContext.Provider value={value}>{children}</VariantSelectionContext.Provider>;
}

/**
 * Reads the shared selection. Returns null outside a provider so components can
 * keep their own local state — the provider is additive, never required.
 */
export function useVariantSelection(): VariantSelectionValue | null {
  return useContext(VariantSelectionContext);
}
