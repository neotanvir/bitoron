/**
 * Shared primitive types for the domain models. These describe the *shape* of
 * persisted rows — they are not tied to any ORM. Prisma (or any other data
 * layer) maps onto them; see `prisma/schema.prisma` and `docs/database/`.
 */

/** Entity identifier. Generated as a cuid by Prisma (`@default(cuid())`). */
export type ID = string;

/**
 * A monetary amount in BDT with 2 decimal places. Represented as a `number` in
 * TypeScript DTOs and as `Decimal(12,2)` in Postgres (see decisions doc) to
 * avoid floating-point rounding errors on money.
 */
export type Money = number;

/** Opaque JSON payload persisted as `Json` in Postgres. */
export type JsonObject = Record<string, unknown>;

/** Timestamps present on every persisted entity. */
export interface Timestamps {
  createdAt: Date;
  updatedAt: Date;
}

/** Optional soft-delete marker for entities that should never be hard-deleted. */
export interface SoftDeletable {
  deletedAt: Date | null;
}
