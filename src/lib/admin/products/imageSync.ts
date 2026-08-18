/**
 * Diff-based ProductImage synchronization planner (Stage 3B).
 *
 * Replaces the former delete-all/recreate sync on product edit, which churned
 * ProductImage ids, rewrote every row on every save, and renumbered
 * positions. This module is a PURE function: given the existing rows for
 * exactly one product and the incoming ordered image list, it produces the
 * minimal set of create/update/delete operations plus the list of incoming
 * ids that did not match this product (the caller must reject any of those
 * that exist in the database — they belong to another product).
 *
 * Conventions preserved from the previous implementation:
 *  - `position` is the incoming array index (0-based), matching the historic
 *    create/save contract.
 *  - Rows are matched by ProductImage.id; incoming items without a matching
 *    id (temp client ids like `img_…`/`med_…`) are creations.
 *  - `alt` is persisted from the incoming display name (empty → null),
 *    closing the round-trip the old sync silently dropped.
 */

export interface ExistingProductImageRow {
  id: string;
  url: string;
  alt: string | null;
  position: number;
  mediaAssetId: string | null;
}

export interface IncomingProductImage {
  /** Existing ProductImage id when the image is already attached to the product; temp id otherwise. */
  id?: string;
  url: string;
  /** Display name (round-trips the `alt` column). */
  name?: string;
  mediaAssetId?: string | null;
}

export interface ImageSyncWrite {
  url: string;
  alt: string | null;
  position: number;
  mediaAssetId: string | null;
}

export type ImageSyncOperation =
  | { op: "update"; id: string; data: ImageSyncWrite }
  | { op: "create"; data: ImageSyncWrite }
  | { op: "delete"; id: string };

export interface ImageSyncPlan {
  operations: ImageSyncOperation[];
  /** Incoming ids that matched no row of THIS product — caller must verify they don't exist elsewhere. */
  unmatchedIds: string[];
  /** Diagnostics for logging/auditing. */
  summary: { updates: number; creates: number; deletes: number; unchanged: number };
}

export function computeImageSyncPlan(
  existing: ExistingProductImageRow[],
  incoming: IncomingProductImage[],
): ImageSyncPlan {
  const existingById = new Map(existing.map((row) => [row.id, row]));
  const matchedIds = new Set<string>();
  const unmatchedIds: string[] = [];
  const operations: ImageSyncOperation[] = [];
  let unchanged = 0;

  incoming.forEach((image, idx) => {
    const target: ImageSyncWrite = {
      url: image.url,
      alt: image.name?.trim() || null,
      position: idx,
      mediaAssetId: image.mediaAssetId ?? null,
    };

    const existingRow = image.id ? existingById.get(image.id) : undefined;
    if (existingRow) {
      matchedIds.add(existingRow.id);
      const changed =
        existingRow.url !== target.url ||
        existingRow.alt !== target.alt ||
        existingRow.position !== target.position ||
        existingRow.mediaAssetId !== target.mediaAssetId;
      if (changed) {
        operations.push({ op: "update", id: existingRow.id, data: target });
      } else {
        unchanged++;
      }
    } else {
      if (image.id) unmatchedIds.push(image.id);
      operations.push({ op: "create", data: target });
    }
  });

  for (const row of existing) {
    if (!matchedIds.has(row.id)) {
      operations.push({ op: "delete", id: row.id });
    }
  }

  return {
    operations,
    unmatchedIds,
    summary: {
      updates: operations.filter((o) => o.op === "update").length,
      creates: operations.filter((o) => o.op === "create").length,
      deletes: operations.filter((o) => o.op === "delete").length,
      unchanged,
    },
  };
}
