import crypto from "crypto";
import type { SqlTx } from "./sqlClient";
import { quoteIdent, type StatementMeta } from "./dumpFormat";

/**
 * Catalog introspection for the application schema (public). Produces a
 * structured model and an ordered DDL plan from PostgreSQL's own definition
 * functions (format_type, pg_get_expr, pg_get_constraintdef, pg_get_indexdef),
 * so the generated SQL is exactly what the server itself would print.
 *
 * Callers MUST run this with `SET LOCAL search_path TO <schema>` so that
 * constraint/default/type definitions come back unqualified — that is what
 * lets the same dump load into an isolated staging schema. pg_get_indexdef
 * always schema-qualifies the table, so index DDL is rewritten here with an
 * exact, count-checked replacement (the dump fails closed otherwise).
 *
 * Anything the application dump cannot faithfully carry (triggers, row
 * security policies, partitioning/inheritance, schema-local domains or
 * composite column types) makes introspection FAIL rather than silently
 * producing an incomplete "recoverable" backup.
 */

export class UnsupportedSchemaError extends Error {
  constructor(readonly problems: string[]) {
    super(`Application schema contains objects the application dump cannot carry: ${problems.join("; ")}`);
    this.name = "UnsupportedSchemaError";
  }
}

export interface IntrospectedColumn {
  name: string;
  type: string;
  notNull: boolean;
  /** "" | "a" (ALWAYS) | "d" (BY DEFAULT) */
  identity: string;
  /** "" | "s" (STORED) */
  generated: string;
  defaultExpr: string | null;
  collation: string | null;
}

export interface IntrospectedTable {
  oid: string;
  name: string;
  unlogged: boolean;
  rowSecurity: boolean;
  forceRowSecurity: boolean;
  columns: IntrospectedColumn[];
  primaryKeyColumns: string[];
}

export interface IntrospectedSequence {
  name: string;
  dataType: string;
  start: string;
  increment: string;
  min: string;
  max: string;
  cache: string;
  cycle: boolean;
  identity: boolean;
  ownedByTable: string | null;
  ownedByColumn: string | null;
}

export interface IntrospectedConstraint {
  name: string;
  table: string;
  type: "p" | "u" | "c" | "x" | "f";
  definition: string;
}

export interface IntrospectedIndex {
  name: string;
  table: string;
  definition: string;
}

export interface IntrospectedSchema {
  schema: string;
  database: string;
  serverVersion: string;
  enums: Array<{ name: string; labels: string[] }>;
  sequences: IntrospectedSequence[];
  tables: IntrospectedTable[];
  constraints: IntrospectedConstraint[];
  indexes: IntrospectedIndex[];
  warnings: string[];
}

export interface PlannedStatement {
  meta: StatementMeta;
  sql: string;
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export async function applySnapshotSettings(sql: SqlTx, schema: string): Promise<void> {
  await sql.exec(`SET LOCAL search_path TO ${quoteIdent(schema)}`);
  await sql.exec(`SET LOCAL "DateStyle" TO 'ISO, YMD'`);
  await sql.exec(`SET LOCAL "IntervalStyle" TO 'postgres'`);
  await sql.exec(`SET LOCAL "TimeZone" TO 'UTC'`);
  await sql.exec(`SET LOCAL extra_float_digits TO 3`);
  await sql.exec(`SET LOCAL bytea_output TO 'hex'`);
}

export async function introspectApplicationSchema(sql: SqlTx, schema: string): Promise<IntrospectedSchema> {
  const problems: string[] = [];
  const warnings: string[] = [];

  const [server] = await sql.query<{ version: string; database: string }>(
    `SELECT current_setting('server_version') AS version, current_database() AS database`,
  );

  const schemaExists = await sql.query<{ ok: boolean }>(`SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = $1) AS ok`, schema);
  if (!schemaExists[0]?.ok) throw new UnsupportedSchemaError([`schema ${schema} does not exist`]);

  const enums = (
    await sql.query<{ name: string; labels: string }>(
      `SELECT t.typname AS name, json_agg(e.enumlabel ORDER BY e.enumsortorder)::text AS labels
         FROM pg_type t
         JOIN pg_namespace n ON n.oid = t.typnamespace
         JOIN pg_enum e ON e.enumtypid = t.oid
        WHERE n.nspname = $1
        GROUP BY t.typname
        ORDER BY t.typname`,
      schema,
    )
  ).map((r) => ({ name: r.name, labels: JSON.parse(r.labels) as string[] }));

  const tableRows = await sql.query<{ oid: string; name: string; persistence: string; rls: boolean; force_rls: boolean }>(
    `SELECT c.oid::text AS oid, c.relname AS name, c.relpersistence::text AS persistence,
            c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND c.relkind = 'r'
      ORDER BY c.relname`,
    schema,
  );

  const otherRelations = await sql.query<{ name: string; kind: string }>(
    `SELECT c.relname AS name, c.relkind::text AS kind
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND c.relkind IN ('p', 'v', 'm', 'f')
      ORDER BY c.relname`,
    schema,
  );
  for (const rel of otherRelations) {
    if (rel.kind === "p" || rel.kind === "f") problems.push(`${rel.kind === "p" ? "partitioned" : "foreign"} table ${rel.name}`);
    else warnings.push(`${rel.kind === "v" ? "view" : "materialized view"} ${rel.name} is not included in the application dump`);
  }

  const inheritance = await sql.query<{ name: string }>(
    `SELECT c.relname AS name FROM pg_inherits i
       JOIN pg_class c ON c.oid = i.inhrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1`,
    schema,
  );
  for (const r of inheritance) problems.push(`table inheritance on ${r.name}`);

  const triggers = await sql.query<{ name: string; table: string }>(
    `SELECT t.tgname AS name, c.relname AS "table" FROM pg_trigger t
       JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND NOT t.tgisinternal`,
    schema,
  );
  for (const t of triggers) problems.push(`trigger ${t.name} on ${t.table}`);

  const policies = await sql.query<{ name: string; table: string }>(
    `SELECT p.polname AS name, c.relname AS "table" FROM pg_policy p
       JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1`,
    schema,
  );
  for (const p of policies) problems.push(`row security policy ${p.name} on ${p.table}`);

  const functions = await sql.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = $1`,
    schema,
  );
  if ((functions[0]?.count ?? 0) > 0) warnings.push(`${functions[0].count} function(s) in ${schema} are not included in the application dump`);

  const tables: IntrospectedTable[] = [];
  for (const t of tableRows) {
    const columns = await sql.query<{
      name: string;
      type: string;
      not_null: boolean;
      identity: string;
      generated: string;
      default_expr: string | null;
      collation: string | null;
      typtype: string;
      type_schema: string;
    }>(
      `SELECT a.attname AS name,
              format_type(a.atttypid, a.atttypmod) AS type,
              a.attnotnull AS not_null,
              a.attidentity::text AS identity,
              a.attgenerated::text AS generated,
              pg_get_expr(d.adbin, d.adrelid) AS default_expr,
              CASE WHEN a.attcollation <> 0 AND a.attcollation <> ty.typcollation
                   THEN (SELECT quote_ident(cn.nspname) || '.' || quote_ident(co.collname)
                           FROM pg_collation co JOIN pg_namespace cn ON cn.oid = co.collnamespace
                          WHERE co.oid = a.attcollation)
              END AS collation,
              ty.typtype::text AS typtype,
              tn.nspname AS type_schema
         FROM pg_attribute a
         JOIN pg_type ty ON ty.oid = a.atttypid
         JOIN pg_namespace tn ON tn.oid = ty.typnamespace
         LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = $1::oid AND a.attnum > 0 AND NOT a.attisdropped
        ORDER BY a.attnum`,
      t.oid,
    );
    for (const c of columns) {
      if (c.type_schema === schema && c.typtype !== "e") {
        problems.push(`column ${t.name}.${c.name} uses schema-local non-enum type ${c.type}`);
      }
    }
    const pk = await sql.query<{ name: string }>(
      `SELECT a.attname AS name
         FROM pg_index i
         CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
         JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
        WHERE i.indrelid = $1::oid AND i.indisprimary
        ORDER BY k.ord`,
      t.oid,
    );
    tables.push({
      oid: t.oid,
      name: t.name,
      unlogged: t.persistence === "u",
      rowSecurity: t.rls,
      forceRowSecurity: t.force_rls,
      columns: columns.map((c) => ({
        name: c.name,
        type: c.type,
        notNull: c.not_null,
        identity: c.identity ?? "",
        generated: c.generated ?? "",
        defaultExpr: c.default_expr,
        collation: c.collation,
      })),
      primaryKeyColumns: pk.map((r) => r.name),
    });
  }

  const sequences = (
    await sql.query<{
      name: string;
      data_type: string;
      start: string;
      increment: string;
      min: string;
      max: string;
      cache: string;
      cycle: boolean;
      identity: boolean;
      owned_table: string | null;
      owned_column: string | null;
    }>(
      `SELECT c.relname AS name,
              format_type(s.seqtypid, NULL) AS data_type,
              s.seqstart::text AS start, s.seqincrement::text AS increment,
              s.seqmin::text AS min, s.seqmax::text AS max, s.seqcache::text AS cache, s.seqcycle AS cycle,
              EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'i') AS identity,
              (SELECT tc.relname FROM pg_depend d JOIN pg_class tc ON tc.oid = d.refobjid
                WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.refclassid = 'pg_class'::regclass AND d.deptype IN ('a', 'i') LIMIT 1) AS owned_table,
              (SELECT ta.attname FROM pg_depend d JOIN pg_attribute ta ON ta.attrelid = d.refobjid AND ta.attnum = d.refobjsubid
                WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.refclassid = 'pg_class'::regclass AND d.deptype IN ('a', 'i') LIMIT 1) AS owned_column
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_sequence s ON s.seqrelid = c.oid
        WHERE n.nspname = $1 AND c.relkind = 'S'
        ORDER BY c.relname`,
      schema,
    )
  ).map((s) => ({
    name: s.name,
    dataType: s.data_type,
    start: s.start,
    increment: s.increment,
    min: s.min,
    max: s.max,
    cache: s.cache,
    cycle: s.cycle,
    identity: s.identity,
    ownedByTable: s.owned_table,
    ownedByColumn: s.owned_column,
  }));

  const constraints = (
    await sql.query<{ name: string; table: string; type: string; definition: string }>(
      `SELECT con.conname AS name, c.relname AS "table", con.contype::text AS type, pg_get_constraintdef(con.oid) AS definition
         FROM pg_constraint con
         JOIN pg_class c ON c.oid = con.conrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = $1 AND c.relkind = 'r' AND con.contype IN ('p', 'u', 'c', 'x', 'f')
        ORDER BY c.relname, con.contype, con.conname`,
      schema,
    )
  ).map((c) => ({ name: c.name, table: c.table, type: c.type as IntrospectedConstraint["type"], definition: c.definition }));

  const indexRows = await sql.query<{ name: string; table: string; definition: string; qualified_table: string }>(
    `SELECT ic.relname AS name, c.relname AS "table", pg_get_indexdef(i.indexrelid) AS definition,
            quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS qualified_table
       FROM pg_index i
       JOIN pg_class ic ON ic.oid = i.indexrelid
       JOIN pg_class c ON c.oid = i.indrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND c.relkind = 'r'
        AND NOT EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid = i.indexrelid AND con.contype IN ('p', 'u', 'x'))
      ORDER BY c.relname, ic.relname`,
    schema,
  );
  const indexes: IntrospectedIndex[] = indexRows.map((r) => {
    const needle = ` ON ${r.qualified_table} `;
    const occurrences = r.definition.split(needle).length - 1;
    if (occurrences !== 1) {
      problems.push(`index ${r.name} definition could not be made schema-independent`);
      return { name: r.name, table: r.table, definition: r.definition };
    }
    return { name: r.name, table: r.table, definition: r.definition.replace(needle, ` ON ${quoteIdent(r.table)} `) };
  });

  if (problems.length > 0) throw new UnsupportedSchemaError(problems);

  return {
    schema,
    database: server?.database ?? "unknown",
    serverVersion: server?.version ?? "unknown",
    enums,
    sequences,
    tables,
    constraints,
    indexes,
    warnings,
  };
}

function columnDefinition(c: IntrospectedColumn): string {
  let def = `    ${quoteIdent(c.name)} ${c.type}`;
  if (c.collation) def += ` COLLATE ${c.collation}`;
  if (c.generated === "s" && c.defaultExpr) {
    def += ` GENERATED ALWAYS AS (${c.defaultExpr}) STORED`;
  } else if (c.identity === "a") {
    def += " GENERATED ALWAYS AS IDENTITY";
  } else if (c.identity === "d") {
    def += " GENERATED BY DEFAULT AS IDENTITY";
  } else if (c.defaultExpr !== null) {
    def += ` DEFAULT ${c.defaultExpr}`;
  }
  if (c.notNull) def += " NOT NULL";
  return def;
}

/** Ordered DDL plan (no data, no sequence values). Also the input to the schema fingerprint. */
export function planSchemaDdl(model: IntrospectedSchema): {
  beforeData: PlannedStatement[];
  afterData: PlannedStatement[];
} {
  const beforeData: PlannedStatement[] = [];
  const afterData: PlannedStatement[] = [];

  for (const e of model.enums) {
    beforeData.push({
      meta: { kind: "create-type", name: e.name },
      sql: `CREATE TYPE ${quoteIdent(e.name)} AS ENUM (${e.labels.map(sqlLiteral).join(", ")});`,
    });
  }
  for (const s of model.sequences.filter((x) => !x.identity)) {
    beforeData.push({
      meta: { kind: "create-sequence", name: s.name },
      sql:
        `CREATE SEQUENCE ${quoteIdent(s.name)} AS ${s.dataType} INCREMENT BY ${s.increment} MINVALUE ${s.min} ` +
        `MAXVALUE ${s.max} START WITH ${s.start} CACHE ${s.cache}${s.cycle ? " CYCLE" : " NO CYCLE"};`,
    });
  }
  for (const t of model.tables) {
    beforeData.push({
      meta: { kind: "create-table", table: t.name },
      sql: `CREATE ${t.unlogged ? "UNLOGGED " : ""}TABLE ${quoteIdent(t.name)} (\n${t.columns.map(columnDefinition).join(",\n")}\n);`,
    });
  }
  for (const s of model.sequences.filter((x) => !x.identity && x.ownedByTable && x.ownedByColumn)) {
    beforeData.push({
      meta: { kind: "sequence-owned-by", name: s.name, table: s.ownedByTable! },
      sql: `ALTER SEQUENCE ${quoteIdent(s.name)} OWNED BY ${quoteIdent(s.ownedByTable!)}.${quoteIdent(s.ownedByColumn!)};`,
    });
  }

  const nonFk = model.constraints.filter((c) => c.type !== "f");
  const fk = model.constraints.filter((c) => c.type === "f");
  for (const c of [...nonFk, ...fk]) {
    afterData.push({
      meta: { kind: "add-constraint", table: c.table, name: c.name, constraintType: c.type },
      sql: `ALTER TABLE ${quoteIdent(c.table)} ADD CONSTRAINT ${quoteIdent(c.name)} ${c.definition};`,
    });
  }
  for (const i of model.indexes) {
    afterData.push({ meta: { kind: "create-index", table: i.table, name: i.name }, sql: `${i.definition};` });
  }
  for (const t of model.tables.filter((x) => x.rowSecurity)) {
    afterData.push({ meta: { kind: "enable-rls", table: t.name }, sql: `ALTER TABLE ${quoteIdent(t.name)} ENABLE ROW LEVEL SECURITY;` });
    if (t.forceRowSecurity) {
      afterData.push({ meta: { kind: "enable-rls", table: t.name }, sql: `ALTER TABLE ${quoteIdent(t.name)} FORCE ROW LEVEL SECURITY;` });
    }
  }
  return { beforeData, afterData };
}

export function schemaFingerprint(model: IntrospectedSchema): string {
  const { beforeData, afterData } = planSchemaDdl(model);
  const hash = crypto.createHash("sha256");
  for (const s of [...beforeData, ...afterData]) hash.update(`${s.sql}\n`);
  return hash.digest("hex");
}

export async function readAppliedMigrations(sql: SqlTx, schema: string): Promise<string[]> {
  const exists = await sql.query<{ ok: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                     WHERE n.nspname = $1 AND c.relname = '_prisma_migrations' AND c.relkind = 'r') AS ok`,
    schema,
  );
  if (!exists[0]?.ok) return [];
  const rows = await sql.query<{ name: string }>(
    `SELECT migration_name AS name FROM ${quoteIdent(schema)}."_prisma_migrations"
      WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL
      ORDER BY migration_name`,
  );
  return rows.map((r) => r.name);
}

export function sequenceValueStatement(seq: IntrospectedSequence, lastValue: string, isCalled: boolean): PlannedStatement {
  const target =
    seq.identity && seq.ownedByTable && seq.ownedByColumn
      ? `pg_catalog.pg_get_serial_sequence(${sqlLiteral(quoteIdent(seq.ownedByTable))}, ${sqlLiteral(seq.ownedByColumn)})`
      : sqlLiteral(quoteIdent(seq.name));
  return {
    meta: { kind: "sequence-value", name: seq.name },
    sql: `SELECT pg_catalog.setval(${target}, ${lastValue}, ${isCalled ? "true" : "false"});`,
  };
}
