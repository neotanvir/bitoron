import fs from "fs";
import path from "path";
import type { PrismaClient } from "@prisma/client";
import { APPLICATION_SCHEMA, BOOKKEEPING_TABLES, EPHEMERAL_DATA_TABLES, REQUIRED_APPLICATION_TABLES, type BackupManifest } from "./manifest";

/**
 * Post-restore health checks. A restore is reported COMPLETED only when every
 * check passes; otherwise the request ends RESTORED_HEALTH_CHECK_FAILED
 * (the data WAS restored — the emergency backup is the rollback point).
 *
 * HTTP checks require an explicit RESTORE_HEALTH_CHECK_BASE_URL. There is no
 * localhost fallback: checking the wrong server would report a false pass.
 */

export interface HealthCheckResult {
  check: string;
  status: "PASS" | "FAIL";
  details: string;
}

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ status: number; json(): Promise<unknown> }>;

export function resolveHealthCheckBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.RESTORE_HEALTH_CHECK_BASE_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.origin;
  } catch {
    return null;
  }
}

/** Migration folder names shipped with the running application, when the folder is deployed. */
export function readShippedMigrations(cwd: string = process.cwd()): string[] | null {
  const dir = path.join(cwd, "prisma", "migrations");
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^\d{14}_/.test(d.name))
      .map((d) => d.name)
      .sort();
  } catch {
    return null;
  }
}

export async function runPostRestoreHealthChecks(params: {
  client: PrismaClient;
  manifest: BackupManifest;
  baseUrl: string;
  shippedMigrations?: string[] | null;
  fetchImpl?: Fetch;
  timeoutMs?: number;
}): Promise<HealthCheckResult[]> {
  const results: HealthCheckResult[] = [];
  const pass = (check: string, details: string) => results.push({ check, status: "PASS", details });
  const fail = (check: string, details: string) => results.push({ check, status: "FAIL", details: details.slice(0, 300) });
  const db = params.client;
  const schema = APPLICATION_SCHEMA;

  try {
    await db.$queryRawUnsafe("SELECT 1");
    pass("database connectivity", "SELECT 1 succeeded");
  } catch (err) {
    fail("database connectivity", err instanceof Error ? err.message : String(err));
    return results; // nothing else can be meaningful
  }

  const modelProbes: Array<[string, () => Promise<unknown>]> = [
    ["User", () => db.user.findMany({ take: 1 })],
    ["Account", () => db.account.findMany({ take: 1 })],
    ["Role", () => db.role.findMany({ take: 1 })],
    ["Category", () => db.category.findMany({ take: 1 })],
    ["Product", () => db.product.findMany({ take: 1 })],
    ["ProductVariant", () => db.productVariant.findMany({ take: 1 })],
    ["Order", () => db.order.findMany({ take: 1 })],
    ["OrderItem", () => db.orderItem.findMany({ take: 1 })],
    ["Reseller", () => db.reseller.findMany({ take: 1 })],
    ["Wallet", () => db.wallet.findMany({ take: 1 })],
    ["WalletTransaction", () => db.walletTransaction.findMany({ take: 1 })],
    ["SystemSetting", () => db.systemSetting.findMany({ take: 1 })],
  ];
  const probeFailures: string[] = [];
  for (const [name, probe] of modelProbes) {
    try {
      await probe();
    } catch (err) {
      probeFailures.push(`${name}: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
    }
  }
  if (probeFailures.length) fail("Prisma model access (catalog, orders, resellers, wallets, settings, auth)", probeFailures.join("; "));
  else pass("Prisma model access (catalog, orders, resellers, wallets, settings, auth)", `${modelProbes.length} models readable with the application's Prisma schema`);

  try {
    const rows = await db.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT migration_name AS name FROM "${schema}"."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`,
    );
    const live = rows.map((r) => r.name);
    const expected = [...params.manifest.migrations.names].sort();
    if (JSON.stringify(live) !== JSON.stringify(expected)) fail("migrations match backup", `live ${live.length} vs backup ${expected.length}`);
    else pass("migrations match backup", `${live.length} applied, head ${live.at(-1) ?? "none"}`);
    if (params.shippedMigrations) {
      if (JSON.stringify(live) !== JSON.stringify(params.shippedMigrations)) fail("migrations match deployed application", `live ${live.length} vs shipped ${params.shippedMigrations.length}`);
      else pass("migrations match deployed application", `${live.length} migrations`);
    }
  } catch (err) {
    fail("migrations match backup", err instanceof Error ? err.message : String(err));
  }

  try {
    const tables = await db.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relkind = 'r'`,
      schema,
    );
    const present = new Set(tables.map((t) => t.name));
    const missing = [...new Set([...REQUIRED_APPLICATION_TABLES, ...params.manifest.tables.map((t) => t.name)])].filter((t) => !present.has(t));
    if (missing.length) fail("required tables present", `missing: ${missing.join(", ")}`);
    else pass("required tables present", `${present.size} tables`);

    const enums = await db.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT t.typname AS name FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = $1 AND t.typtype = 'e'`,
      schema,
    );
    const enumSet = new Set(enums.map((e) => e.name));
    const missingEnums = params.manifest.enums.filter((e) => !enumSet.has(e));
    if (missingEnums.length) fail("required enums present", `missing: ${missingEnums.join(", ")}`);
    else pass("required enums present", `${params.manifest.enums.length} enums`);

    const cons = await db.$queryRawUnsafe<Array<{ type: string; count: number }>>(
      `SELECT con.contype::text AS type, count(*)::int AS count FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND c.relkind = 'r' AND con.contype IN ('p','u','c','x','f') GROUP BY 1`,
      schema,
    );
    const got = (t: string) => cons.find((c) => c.type === t)?.count ?? 0;
    const m = params.manifest.constraints;
    if (got("p") !== m.primaryKey || got("f") !== m.foreignKey || got("u") !== m.unique || got("c") !== m.check) {
      fail("constraints match backup", `PK ${got("p")}/${m.primaryKey}, FK ${got("f")}/${m.foreignKey}, unique ${got("u")}/${m.unique}, check ${got("c")}/${m.check}`);
    } else {
      pass("constraints match backup", `PK ${m.primaryKey}, FK ${m.foreignKey}`);
    }

    const [{ count: idx }] = await db.$queryRawUnsafe<Array<{ count: number }>>(
      `SELECT count(*)::int AS count FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = $1 AND c.relkind = 'r' AND NOT EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid = i.indexrelid AND con.contype IN ('p','u','x'))`,
      schema,
    );
    if (idx !== params.manifest.indexes) fail("indexes match backup", `${idx} present, backup has ${params.manifest.indexes}`);
    else pass("indexes match backup", `${idx} indexes`);
  } catch (err) {
    fail("schema consistency", err instanceof Error ? err.message : String(err));
  }

  // Exact equality was already proven INSIDE the restore transaction (restoreEngine). After COMMIT the
  // application is live again and may legitimately write rows (sessions, rate limits, new orders), so
  // the post-commit check is traffic-tolerant: no restored data may be missing, core business tables
  // must hold at least the backup's rows, ephemeral auth tables are ignored.
  const CORE_TABLES = ["User", "Account", "Role", "Category", "Product", "ProductVariant", "Order", "OrderItem", "Reseller", "Wallet", "WalletTransaction", "SystemSetting", "_prisma_migrations"];
  const rowProblems: string[] = [];
  const drift: string[] = [];
  for (const t of params.manifest.tables) {
    if (BOOKKEEPING_TABLES.includes(t.name) || EPHEMERAL_DATA_TABLES.includes(t.name)) continue;
    try {
      const [{ count }] = await db.$queryRawUnsafe<Array<{ count: string }>>(`SELECT count(*)::text AS count FROM "${schema}"."${t.name.replace(/"/g, '""')}"`);
      const n = Number(count);
      if (t.dataRows > 0 && n === 0) rowProblems.push(`${t.name} is empty but the backup has ${t.dataRows} rows`);
      else if (CORE_TABLES.includes(t.name) && n < t.dataRows) rowProblems.push(`${t.name} ${n} < backup ${t.dataRows}`);
      else if (n !== t.dataRows) drift.push(`${t.name} ${t.dataRows}→${n}`);
    } catch (err) {
      rowProblems.push(`${t.name}: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
    }
  }
  if (rowProblems.length) fail("restored data present (representative row counts)", rowProblems.slice(0, 10).join("; "));
  else pass("restored data present (representative row counts)", drift.length ? `all restored data present; live activity since commit: ${drift.slice(0, 5).join(", ")}` : "every restored table matches the backup");

  const fetchImpl: Fetch = params.fetchImpl ?? ((url, init) => fetch(url, { ...init, cache: "no-store" }) as never);
  const http = async (check: string, pathname: string, ok: (status: number, body: unknown) => boolean, parseJson = false) => {
    try {
      const res = await fetchImpl(new URL(pathname, params.baseUrl).toString(), { signal: AbortSignal.timeout(params.timeoutMs ?? 15000) });
      const body = parseJson ? await res.json().catch(() => null) : null;
      if (ok(res.status, body)) pass(check, `HTTP ${res.status}`);
      else fail(check, `HTTP ${res.status}`);
    } catch (err) {
      fail(check, err instanceof Error ? err.message : String(err));
    }
  };
  await http("application health endpoint (/api/version)", "/api/version", (s, b) => s === 200 && !!b && (b as { status?: string }).status === "online", true);
  await http("authentication infrastructure (/api/auth/get-session)", "/api/auth/get-session", (s) => s < 500);
  await http("storefront homepage", "/", (s) => s === 200);
  await http("product catalog page (/products)", "/products", (s) => s === 200);

  return results;
}
