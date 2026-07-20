import type { ID } from "@/lib/database";

/**
 * Repository interfaces — abstractions only, no implementations. Services
 * depend on these so the concrete data layer (a Prisma-backed implementation,
 * later) can be swapped or mocked without touching business logic. See
 * `docs/database/decisions.md`.
 */

export interface Pagination {
  page: number;
  pageSize: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Fields set by the persistence layer, never provided on create/update. */
export type ManagedFields = "id" | "createdAt" | "updatedAt";

/** Shape accepted when creating an entity (id/timestamps are generated). */
export type CreateInput<T> = Omit<T, ManagedFields>;

/** Shape accepted when updating an entity (partial, id/timestamps excluded). */
export type UpdateInput<T> = Partial<Omit<T, ManagedFields>>;

/** Generic CRUD contract shared by entity repositories. */
export interface Repository<TEntity, TCreate = CreateInput<TEntity>, TUpdate = UpdateInput<TEntity>> {
  findById(id: ID): Promise<TEntity | null>;
  findMany(params?: { pagination?: Pagination }): Promise<PaginatedResult<TEntity>>;
  create(input: TCreate): Promise<TEntity>;
  update(id: ID, input: TUpdate): Promise<TEntity>;
  delete(id: ID): Promise<void>;
}
