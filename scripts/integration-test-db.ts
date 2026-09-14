import { PrismaClient } from "@prisma/client";

/**
 * Database isolation boundary for scripts/run-integration-tests.ts.
 *
 * The integration suite exercises real application modules (Better Auth,
 * wallet projection, order repository). Those modules do not take a client —
 * they reach the shared singleton in src/lib/prisma.ts, which lazily runs
 * `new PrismaClient()` against `DATABASE_URL` (loaded from `.env` by Prisma if
 * unset). Handing the suite's own client a `TEST_DATABASE_URL` is therefore
 * NOT enough on its own: every call through the app layer would still land on
 * whatever database `.env` points at.
 *
 * `installIntegrationTestDatabase` closes that gap and fails closed:
 *   1. TEST_DATABASE_URL must be present and point at a local, non-production
 *      PostgreSQL database (see `assertSafeTestDatabaseUrl`).
 *   2. No shared Prisma client may exist yet — one created earlier could
 *      already be bound to DATABASE_URL.
 *   3. DATABASE_URL / DIRECT_URL are overridden in-process with the test URL
 *      BEFORE any client is constructed, so Prisma's `.env` loading (which
 *      never overrides an already-set variable) cannot reintroduce the
 *      original value.
 *   4. The test client is installed as the app's shared singleton, and the
 *      suite verifies `getPrismaClient()` returns that exact instance.
 *   5. A live `current_database()` query through both the app's shared client
 *      and the test client must return the expected test database.
 *
 * Any failure throws IntegrationDbSafetyError before a single test query runs.
 */

export class IntegrationDbSafetyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IntegrationDbSafetyError";
  }
}

/** Hosts a disposable integration database is allowed to live on. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export interface TestDatabaseTarget {
  url: string;
  host: string;
  port: string;
  database: string;
}

/**
 * Validates TEST_DATABASE_URL. Allowlist, not denylist: anything that is not a
 * PostgreSQL database on the local machine is refused, so a new production
 * provider can never slip through an outdated list of remote hostnames.
 */
export function assertSafeTestDatabaseUrl(raw: string | undefined): TestDatabaseTarget {
  if (!raw || !raw.trim()) {
    throw new IntegrationDbSafetyError(
      "TEST_DATABASE_URL is not set. Integration tests require a dedicated local, disposable " +
        "PostgreSQL database and will never fall back to DATABASE_URL.",
    );
  }

  const url = raw.trim();

  // Preserved production guard: explicit refusal for Supabase, reported first.
  if (url.includes("supabase.com") || url.includes("pooler.supabase.com")) {
    throw new IntegrationDbSafetyError(
      "TEST_DATABASE_URL appears to point to production/remote database! " +
        "Integration tests can only run against a dedicated local disposable database.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new IntegrationDbSafetyError("TEST_DATABASE_URL is not a valid connection URL.");
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new IntegrationDbSafetyError(
      `TEST_DATABASE_URL must be a PostgreSQL URL (got protocol "${parsed.protocol}").`,
    );
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!LOCAL_HOSTS.has(host)) {
    throw new IntegrationDbSafetyError(
      `TEST_DATABASE_URL host "${host}" is not a local database host. ` +
        "Integration tests only run against localhost / 127.0.0.1 / ::1.",
    );
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  if (!database) {
    throw new IntegrationDbSafetyError("TEST_DATABASE_URL must name an explicit database.");
  }
  if (/(^|[_.-])prod(uction)?($|[_.-])/i.test(database)) {
    throw new IntegrationDbSafetyError(
      `TEST_DATABASE_URL database "${database}" looks like a production database.`,
    );
  }

  return { url, host, port: parsed.port || "5432", database };
}

/** Human-readable target for logs — never includes credentials or query params. */
export function describeDatabaseUrl(raw: string | undefined): string {
  if (!raw) return "(unset)";
  try {
    const parsed = new URL(raw);
    const database = parsed.pathname.replace(/^\//, "") || "(none)";
    return `host=${parsed.hostname} port=${parsed.port || "5432"} db=${database}`;
  } catch {
    return "(unparseable)";
  }
}

type PrismaGlobal = { prisma?: PrismaClient };

/**
 * Re-checks, at any later point, that the app's shared Prisma singleton is still
 * the installed test client (e.g. after loading app modules).
 */
export async function assertAppClientIsTestClient(testClient: PrismaClient): Promise<void> {
  const appPrismaModule = await import("../src/lib/prisma");
  if (appPrismaModule.getPrismaClient() !== testClient) {
    throw new IntegrationDbSafetyError(
      "The application Prisma singleton is not the integration test client; app code could reach DATABASE_URL.",
    );
  }
}

export interface InstalledTestDatabase {
  prisma: PrismaClient;
  target: TestDatabaseTarget;
}

/**
 * Environment the boundary reads (TEST_DATABASE_URL) and overrides
 * (DATABASE_URL, DIRECT_URL). `process.env` in real runs; a plain object in
 * unit tests so refusal paths can be checked without touching the process.
 */
export type TestDatabaseEnv = Record<string, string | undefined>;

export async function installIntegrationTestDatabase(
  env: TestDatabaseEnv = process.env,
): Promise<InstalledTestDatabase> {
  const target = assertSafeTestDatabaseUrl(env.TEST_DATABASE_URL);
  const globalForPrisma = globalThis as unknown as PrismaGlobal;

  if (globalForPrisma.prisma) {
    throw new IntegrationDbSafetyError(
      "A shared Prisma client already exists before the test database boundary was installed; " +
        "it may be bound to DATABASE_URL. Refusing to run.",
    );
  }

  const originalDatabaseUrl = env.DATABASE_URL;
  env.DATABASE_URL = target.url;
  env.DIRECT_URL = target.url;

  const prisma = new PrismaClient({ datasources: { db: { url: target.url } } });
  globalForPrisma.prisma = prisma;

  try {
    if (env.DATABASE_URL !== target.url || env.DIRECT_URL !== target.url) {
      throw new IntegrationDbSafetyError("DATABASE_URL/DIRECT_URL override did not hold after client construction.");
    }

    // Loaded only now, so the app singleton resolves to the installed client.
    await assertAppClientIsTestClient(prisma);
    const appPrismaModule = await import("../src/lib/prisma");

    await prisma.$connect();
    const [viaTestClient] = await prisma.$queryRaw<Array<{ db: string }>>`SELECT current_database() AS db`;
    const [viaAppClient] = await appPrismaModule.prisma.$queryRaw<Array<{ db: string }>>`SELECT current_database() AS db`;

    if (viaTestClient?.db !== target.database || viaAppClient?.db !== target.database) {
      throw new IntegrationDbSafetyError(
        `Connected database mismatch: expected "${target.database}", test client reached ` +
          `"${viaTestClient?.db}", app client reached "${viaAppClient?.db}".`,
      );
    }
  } catch (err) {
    await prisma.$disconnect().catch(() => undefined);
    delete globalForPrisma.prisma;
    throw err;
  }

  const overridden =
    originalDatabaseUrl && originalDatabaseUrl !== target.url
      ? ` (overrode DATABASE_URL ${describeDatabaseUrl(originalDatabaseUrl)} for this process only)`
      : "";
  console.log(
    `🔒 Integration DB boundary installed: ${describeDatabaseUrl(target.url)}; ` +
      `test client and app singleton verified identical${overridden}.`,
  );

  return { prisma, target };
}
