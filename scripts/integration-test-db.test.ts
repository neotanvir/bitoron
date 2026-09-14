import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import {
  IntegrationDbSafetyError,
  assertSafeTestDatabaseUrl,
  describeDatabaseUrl,
  installIntegrationTestDatabase,
  type TestDatabaseEnv,
} from "./integration-test-db";

/**
 * Unit + source-guard coverage for the integration-test database boundary.
 * Runs without any database: every refusal path fails before a client is
 * constructed or a connection is attempted.
 */

function assertRefused(fn: () => unknown, pattern: RegExp, label: string) {
  assert.throws(
    fn,
    (err: unknown) => err instanceof IntegrationDbSafetyError && pattern.test((err as Error).message),
    label,
  );
}

async function assertRefusedAsync(fn: () => Promise<unknown>, pattern: RegExp, label: string) {
  await assert.rejects(
    fn,
    (err: unknown) => err instanceof IntegrationDbSafetyError && pattern.test((err as Error).message),
    label,
  );
}

export async function runIntegrationTestDbGuardTests() {
  console.log("=== INTEGRATION TEST DATABASE BOUNDARY TESTS ===");

  // 1. Absent TEST_DATABASE_URL is refused
  {
    assertRefused(() => assertSafeTestDatabaseUrl(undefined), /not set/, "undefined refused");
    assertRefused(() => assertSafeTestDatabaseUrl(""), /not set/, "empty refused");
    assertRefused(() => assertSafeTestDatabaseUrl("   "), /not set/, "blank refused");
    console.log("  ✅ PASS: 1. absent TEST_DATABASE_URL is refused");
  }

  // 2. Preserved production guard: Supabase is refused
  {
    assertRefused(
      () => assertSafeTestDatabaseUrl("postgresql://u:p@db.abc.supabase.com:5432/postgres"),
      /production\/remote/,
      "supabase refused",
    );
    assertRefused(
      () => assertSafeTestDatabaseUrl("postgresql://u:p@aws-0-ap.pooler.supabase.com:6543/postgres"),
      /production\/remote/,
      "supabase pooler refused",
    );
    console.log("  ✅ PASS: 2. Supabase hosts refused (existing production guard preserved)");
  }

  // 3. Any non-local host is refused (allowlist, not denylist)
  {
    for (const url of [
      "postgresql://u:p@bitoron.cluster-xyz.ap-northeast-2.rds.amazonaws.com:5432/bitoron_test",
      "postgresql://u:p@10.0.0.5:5432/bitoron_test",
      "postgresql://u:p@db.example.com/bitoron_test",
      "postgresql://u:p@localhost.evil.com/bitoron_test",
      "postgresql://u:p@127.0.0.2/bitoron_test",
    ]) {
      assertRefused(() => assertSafeTestDatabaseUrl(url), /not a local database host/, `remote refused: ${url}`);
    }
    console.log("  ✅ PASS: 3. non-local hosts refused");
  }

  // 4. Wrong scheme / unparseable / missing or production-like database name
  {
    assertRefused(() => assertSafeTestDatabaseUrl("mysql://u:p@localhost/bitoron_test"), /PostgreSQL URL/, "mysql refused");
    assertRefused(() => assertSafeTestDatabaseUrl("not a url"), /not a valid connection URL/, "garbage refused");
    assertRefused(() => assertSafeTestDatabaseUrl("postgresql://u:p@localhost:5432/"), /explicit database/, "no db refused");
    for (const db of ["prod", "production", "bitoron_prod", "bitoron-production", "prod.bitoron"]) {
      assertRefused(
        () => assertSafeTestDatabaseUrl(`postgresql://u:p@localhost:5432/${db}`),
        /looks like a production database/,
        `production-like name refused: ${db}`,
      );
    }
    console.log("  ✅ PASS: 4. wrong scheme, unparseable URL, missing or production-like db name refused");
  }

  // 5. Local PostgreSQL targets are accepted and parsed
  {
    const qa = assertSafeTestDatabaseUrl("postgresql://u:p@127.0.0.1:5432/bitoron_qa");
    assert.deepStrictEqual(
      { host: qa.host, port: qa.port, database: qa.database },
      { host: "127.0.0.1", port: "5432", database: "bitoron_qa" },
    );
    assert.strictEqual(assertSafeTestDatabaseUrl("postgres://u:p@localhost/bitoron_test").port, "5432");
    assert.strictEqual(assertSafeTestDatabaseUrl("postgresql://u:p@[::1]:5433/bitoron_test").host, "::1");
    assert.strictEqual(
      assertSafeTestDatabaseUrl("postgresql://u:p@localhost/bitoron_products_test").database,
      "bitoron_products_test",
      "'products' is not mistaken for 'prod'",
    );
    console.log("  ✅ PASS: 5. local PostgreSQL targets accepted");
  }

  // 6. Log description never leaks credentials
  {
    const described = describeDatabaseUrl("postgresql://admin:SuperSecret@127.0.0.1:5432/bitoron_qa?sslmode=disable");
    assert.strictEqual(described, "host=127.0.0.1 port=5432 db=bitoron_qa");
    assert.ok(!described.includes("SuperSecret") && !described.includes("admin"));
    console.log("  ✅ PASS: 6. database description never includes credentials");
  }

  // 7. install refuses BEFORE touching env or creating a client
  {
    const globalForPrisma = globalThis as unknown as { prisma?: unknown };
    const hadClient = "prisma" in globalForPrisma;
    const previousClient = globalForPrisma.prisma;
    const productionLike = "postgresql://u:p@prod-db.example.com:5432/bitoron";

    try {
      delete globalForPrisma.prisma;

      const absentEnv: TestDatabaseEnv ={ DATABASE_URL: productionLike };
      await assertRefusedAsync(() => installIntegrationTestDatabase(absentEnv), /not set/, "install without TEST_DATABASE_URL");
      assert.strictEqual(absentEnv.DATABASE_URL, productionLike, "env untouched on refusal");
      assert.strictEqual(globalForPrisma.prisma, undefined, "no client created on refusal");

      const remoteEnv: TestDatabaseEnv ={ TEST_DATABASE_URL: productionLike, DATABASE_URL: productionLike };
      await assertRefusedAsync(() => installIntegrationTestDatabase(remoteEnv), /not a local database host/, "install with remote url");
      assert.strictEqual(globalForPrisma.prisma, undefined, "no client created for remote url");

      // A shared client that already exists may be bound to DATABASE_URL → refuse.
      const sentinel = { sentinel: true };
      globalForPrisma.prisma = sentinel;
      const preexistingEnv: TestDatabaseEnv ={
        TEST_DATABASE_URL: "postgresql://u:p@localhost:5432/bitoron_test",
        DATABASE_URL: productionLike,
      };
      await assertRefusedAsync(
        () => installIntegrationTestDatabase(preexistingEnv),
        /already exists/,
        "install with a pre-existing shared client",
      );
      assert.strictEqual(preexistingEnv.DATABASE_URL, productionLike, "DATABASE_URL not overridden when refusing");
      assert.strictEqual(globalForPrisma.prisma, sentinel, "pre-existing client left in place, not replaced");
    } finally {
      if (hadClient) globalForPrisma.prisma = previousClient;
      else delete globalForPrisma.prisma;
    }
    console.log("  ✅ PASS: 7. install refuses before overriding env or constructing a client");
  }

  // 8. Source guard: the runner cannot reach the app's Prisma singleton before the boundary
  {
    const source = fs.readFileSync(path.join(__dirname, "run-integration-tests.ts"), "utf8");

    const valueImports = source
      .split("\n")
      .filter((line) => /^import\s/.test(line) && !/^import\s+type\s/.test(line));
    const allowedValueImports = [
      /from "node:assert"/,
      /from "\.\.\/src\/lib\/orders\/orderNumber"/,
      /from "\.\.\/src\/lib\/auth\/validation"/,
    ];
    for (const line of valueImports) {
      if (/^import\s*\{\s*$/.test(line)) continue; // multi-line import head, checked below
      assert.ok(
        allowedValueImports.some((re) => re.test(line)),
        `runner has an unexpected eager value import (must be type-only or loaded after the boundary): ${line}`,
      );
    }
    assert.ok(
      /import\s*\{[\s\S]*?\}\s*from "\.\/integration-test-db";/.test(source),
      "boundary helpers imported from ./integration-test-db",
    );

    assert.ok(!/new PrismaClient\s*\(/.test(source), "runner must not construct its own PrismaClient");
    assert.ok(!/process\.env\.DATABASE_URL/.test(source), "runner must not read DATABASE_URL");

    const installAt = source.indexOf("await installIntegrationTestDatabase()");
    const loadAt = source.indexOf("appModules = await loadAppModules()");
    const firstTestAt = source.indexOf("await runConcurrentInventoryOversellTest(prisma)");
    assert.ok(installAt > -1 && loadAt > installAt && firstTestAt > loadAt, "boundary → app modules → tests ordering");

    const projectionCalls = source.match(/getProjectedBalance\([^)]*\)/g) ?? [];
    assert.ok(projectionCalls.length > 0, "projection calls present");
    for (const call of projectionCalls) {
      assert.ok(/getProjectedBalance\(\s*[^,]+,\s*\w+\s*\)/.test(call), `projection call must pass the test client: ${call}`);
    }
    console.log("  ✅ PASS: 8. runner loads app modules only after the boundary; no DATABASE_URL fallback path");
  }

  console.log("  Integration test database boundary: all tests passed.\n");
}

if (require.main === module) {
  runIntegrationTestDbGuardTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
