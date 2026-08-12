import "server-only";
import type { Prisma } from "@prisma/client";

/**
 * The single, shared order-number generator for every order-creation path
 * (storefront checkout, reseller-panel orders, admin-created orders).
 * Format: `YYMMDD-NNNNN` (e.g. `260812-00042`) — the date prefix reflects
 * when the order was placed; the NNNNN counter does NOT reset daily, it
 * keeps counting up across the whole calendar year via the database-backed
 * `OrderSequence` row for that year (`OrderSequence.year` / `.current`).
 *
 * Must be called with a transaction client, and the resulting order row
 * must be created in that same transaction, so the sequence increment is
 * atomic with (and rolls back together with) the order it's generated for —
 * a failed order placement never burns a sequence number, and two
 * concurrent placements can never receive the same number (Postgres
 * serializes the `UPDATE ... SET current = current + 1` this upsert
 * compiles to on the same row).
 */
export async function generateOrderNumber(
  tx: Prisma.TransactionClient,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getFullYear();

  // `id` is explicitly supplied (rather than left to the column's
  // `@default("global")`) so a second year's row doesn't collide with the
  // first on the primary key — the schema default is a fixed literal, not
  // a per-row generator, so relying on it here would break order creation
  // the moment a second calendar year's first order is placed.
  const sequence = await tx.orderSequence.upsert({
    where: { year },
    create: { id: String(year), year, current: 1 },
    update: { current: { increment: 1 } },
  });

  const yy = String(year).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const nnnnn = String(sequence.current).padStart(5, "0");

  return `${yy}${mm}${dd}-${nnnnn}`;
}
