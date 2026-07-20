/**
 * Bitoron domain models — persistence-agnostic TypeScript definitions of every
 * entity in the data layer. There is no database client here; these types are
 * the contract that Prisma (`prisma/schema.prisma`) and the repository
 * interfaces (`src/lib/repositories/`) are built against. See `docs/database/`.
 */
export * from "./common";
export * from "./enums";
export * from "./models";
