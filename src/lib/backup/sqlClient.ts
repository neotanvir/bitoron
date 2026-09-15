import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Minimal SQL surface the backup engine needs, so the dumper/restorer can be
 * driven by a Prisma interactive transaction in production and by the same
 * adapter against a disposable local database in tests.
 *
 * All statements run through Prisma's raw APIs one statement at a time. Values
 * are always bound parameters; only catalog-derived identifiers/type names
 * (from pg_catalog functions, quoted with quote_ident/quoteIdent) are inlined.
 */
export interface SqlTx {
  query<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
  exec(sql: string, ...params: unknown[]): Promise<number>;
}

export function prismaTx(tx: Prisma.TransactionClient): SqlTx {
  return {
    query: <T>(sql: string, ...params: unknown[]) => tx.$queryRawUnsafe<T[]>(sql, ...params),
    exec: (sql: string, ...params: unknown[]) => tx.$executeRawUnsafe(sql, ...params),
  };
}

/** Thrown inside a transaction callback purely to force ROLLBACK after a successful trial. */
export class IntentionalRollback<T> extends Error {
  constructor(readonly result: T) {
    super("intentional rollback");
    this.name = "IntentionalRollback";
  }
}

/**
 * Resolves the connection the backup engine uses. DIRECT_URL (session mode,
 * :5432) is preferred — long transactions and DDL are unreliable through the
 * PgBouncer transaction pooler. Never hardcoded; never logged.
 */
export function resolveBackupDatabaseUrl(env: Record<string, string | undefined> = process.env): string {
  const url = (env.DIRECT_URL || env.DATABASE_URL || "").trim();
  if (!url) {
    throw new Error(
      "[backup] Missing required environment configuration: set DIRECT_URL (preferred — direct :5432 session connection) " +
        "or DATABASE_URL. For safety there is no built-in fallback; credentials must never be hardcoded.",
    );
  }
  return url;
}

/** Restores must never go through the transaction pooler: DIRECT_URL only. */
export function resolveRestoreDatabaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const url = (env.DIRECT_URL || "").trim();
  return url || null;
}

/** Host name only — safe to persist and display. */
export function databaseHostOf(url: string): string {
  try {
    return new URL(url).hostname || "unknown";
  } catch {
    return "unknown";
  }
}

export type PrismaClientFactory = (url: string) => PrismaClient;

export const defaultPrismaClientFactory: PrismaClientFactory = (url) =>
  new PrismaClient({ datasources: { db: { url } } });
