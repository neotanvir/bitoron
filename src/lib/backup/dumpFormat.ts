import fs from "fs";
import zlib from "zlib";
import crypto from "crypto";
import readline from "readline";
import { DUMP_FORMAT, DUMP_FORMAT_VERSION } from "./manifest";

/**
 * Bitoron application dump (format v1) — a gzip-compressed, plain SQL file
 * that is BOTH:
 *   1. directly restorable by psql into an empty schema:
 *        psql --single-transaction -v ON_ERROR_STOP=1 -f dump.sql
 *   2. machine-readable without an SQL parser: every statement is framed by
 *      comment marker lines carrying JSON metadata, so the verifier and the
 *      restorer never have to split SQL text themselves.
 *
 *   -- bitoron-app-dump v1 {"backupId":"bk_..."}
 *   ...
 *   -- @bitoron stmt {"kind":"create-table","table":"User"}
 *   CREATE TABLE "User" (...);
 *   -- @bitoron end
 *   ...
 *   -- @bitoron dump-complete {"backupId":"bk_...","statements":123,"dataRows":4567}
 *
 * Row data is carried as a JSON array of TEXT values (PostgreSQL's own text
 * output of every column, SQL NULL → JSON null) inside a dollar-quoted
 * literal and re-cast by PostgreSQL's type input functions on restore — the
 * same round-trip guarantee as COPY text format, without needing COPY FROM
 * STDIN (which only psql can feed).
 */

export const HEADER_PREFIX = `-- ${DUMP_FORMAT} v${DUMP_FORMAT_VERSION} `;
export const STMT_PREFIX = "-- @bitoron stmt ";
export const STMT_END = "-- @bitoron end";
export const FOOTER_PREFIX = "-- @bitoron dump-complete ";

export type StatementKind =
  | "settings"
  | "create-type"
  | "create-sequence"
  | "create-table"
  | "sequence-owned-by"
  | "data"
  | "add-constraint"
  | "create-index"
  | "sequence-value"
  | "enable-rls";

export const STATEMENT_KINDS: readonly StatementKind[] = [
  "settings",
  "create-type",
  "create-sequence",
  "create-table",
  "sequence-owned-by",
  "data",
  "add-constraint",
  "create-index",
  "sequence-value",
  "enable-rls",
];

export interface StatementMeta {
  kind: StatementKind;
  /** Table the statement belongs to (create-table, data, add-constraint, create-index, enable-rls, sequence-owned-by). */
  table?: string;
  /** Enum type name (create-type) or sequence name (create-sequence, sequence-value). */
  name?: string;
  /** p | u | c | x | f (add-constraint). */
  constraintType?: string;
  /** Row count carried by a data statement. */
  rows?: number;
  /** Column count of a data statement's row arrays. */
  columns?: number;
}

export interface DumpStatement {
  meta: StatementMeta;
  sql: string;
}

export interface DumpHeader {
  backupId: string;
}

export interface DumpFooter {
  backupId: string;
  statements: number;
  dataRows: number;
}

export class DumpFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DumpFormatError";
  }
}

export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/** Dollar-quoted literal with a random tag guaranteed not to occur in the body. */
export function dollarQuote(body: string): string {
  for (let i = 0; i < 16; i++) {
    const tag = `$bd${crypto.randomBytes(8).toString("hex")}$`;
    if (!body.includes(tag)) return `${tag}${body}${tag}`;
  }
  throw new DumpFormatError("Could not choose a dollar-quote tag for a data literal.");
}

export interface DataColumn {
  /** Unquoted column name. */
  name: string;
  /** format_type() text, e.g. `numeric(12,2)`, `"ProductStatus"`, `timestamp(3) without time zone`. */
  type: string;
}

/**
 * INSERT that re-casts JSON text values through PostgreSQL's type input
 * functions. `rows` are arrays of text (or null) in column order.
 */
export function buildDataStatement(
  table: string,
  columns: DataColumn[],
  rows: Array<Array<string | null>>,
  options: { overridingSystemValue?: boolean } = {},
): string {
  if (columns.length === 0) throw new DumpFormatError(`Table ${table} has no insertable columns.`);
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== columns.length) {
      throw new DumpFormatError(`Row width mismatch for ${table}.`);
    }
  }
  const colList = columns.map((c) => quoteIdent(c.name)).join(", ");
  const selectList = columns.map((c, i) => `(r->>${i})::${c.type}`).join(", ");
  const literal = dollarQuote(JSON.stringify(rows));
  return (
    `INSERT INTO ${quoteIdent(table)} (${colList})${options.overridingSystemValue ? " OVERRIDING SYSTEM VALUE" : ""}\n` +
    `SELECT ${selectList}\nFROM json_array_elements(${literal}::json) AS d(r);`
  );
}

/**
 * Parses the JSON row literal back out of a data statement produced by
 * buildDataStatement (used by the verifier to count rows and widths inside
 * the artifact itself, independent of the manifest).
 */
export function extractDataRows(sql: string): unknown {
  const match = sql.match(/json_array_elements\((\$bd[0-9a-f]{16}\$)([\s\S]*)\1::json\) AS d\(r\);$/);
  if (!match) throw new DumpFormatError("Data statement literal not found.");
  return JSON.parse(match[2]);
}

interface Sink {
  write(chunk: string): Promise<void>;
}

/**
 * Writes the framed dump into a gzip stream while hashing the COMPRESSED
 * bytes (the artifact's recorded sha256 is the hash of the .sql.gz file).
 */
export class DumpWriter {
  private statementCount = 0;
  private dataRows = 0;
  private finished = false;
  private readonly hash = crypto.createHash("sha256");
  private readonly gzip = zlib.createGzip({ level: 9 });
  private bytesWritten = 0;
  private readonly done: Promise<void>;
  private readonly sink: Sink;
  private streamError: Error | null = null;

  constructor(private readonly fd: number) {
    const out = fs.createWriteStream("", { fd, autoClose: false });
    this.gzip.on("data", (chunk: Buffer) => {
      this.hash.update(chunk);
      this.bytesWritten += chunk.length;
    });
    this.done = new Promise<void>((resolve, reject) => {
      this.gzip.on("error", (err) => {
        this.streamError ??= err;
        reject(err);
      });
      out.on("error", (err) => {
        // e.g. ENOSPC — make every pending/future write fail instead of hanging.
        this.streamError ??= err;
        this.gzip.destroy(err);
        reject(err);
      });
      out.on("finish", () => resolve());
    });
    this.done.catch(() => undefined);
    this.gzip.pipe(out);
    this.sink = {
      write: (chunk: string) =>
        new Promise<void>((resolve, reject) => {
          if (this.streamError) return reject(this.streamError);
          const ok = this.gzip.write(chunk);
          if (ok) return resolve();
          const onDrain = () => {
            this.gzip.off("error", onError);
            resolve();
          };
          const onError = (err: Error) => {
            this.gzip.off("drain", onDrain);
            reject(err);
          };
          this.gzip.once("drain", onDrain);
          this.gzip.once("error", onError);
        }),
    };
  }

  async header(backupId: string, lines: string[]): Promise<void> {
    await this.sink.write(`${HEADER_PREFIX}${JSON.stringify({ backupId })}\n`);
    for (const line of lines) {
      if (line.includes("\n") || line.startsWith("-- @bitoron")) throw new DumpFormatError("Invalid header line.");
      await this.sink.write(`-- ${line}\n`);
    }
  }

  async statement(meta: StatementMeta, sql: string): Promise<void> {
    if (this.finished) throw new DumpFormatError("Writer already finished.");
    const body = sql.trimEnd();
    if (!body.endsWith(";")) throw new DumpFormatError(`Statement (${meta.kind}) must end with a semicolon.`);
    for (const line of body.split("\n")) {
      if (line.startsWith("-- @bitoron") || line.startsWith(HEADER_PREFIX.trimEnd())) {
        throw new DumpFormatError("Statement text collides with a dump frame marker.");
      }
    }
    await this.sink.write(`${STMT_PREFIX}${JSON.stringify(meta)}\n${body}\n${STMT_END}\n`);
    this.statementCount++;
    if (meta.kind === "data") this.dataRows += meta.rows ?? 0;
  }

  get counts(): { statements: number; dataRows: number } {
    return { statements: this.statementCount, dataRows: this.dataRows };
  }

  /** Writes the footer, flushes gzip, fsyncs. Returns size + sha256 of the compressed file. */
  async finish(backupId: string): Promise<{ sha256: string; sizeBytes: number; statements: number; dataRows: number }> {
    const footer: DumpFooter = { backupId, statements: this.statementCount, dataRows: this.dataRows };
    await this.sink.write(`${FOOTER_PREFIX}${JSON.stringify(footer)}\n`);
    this.finished = true;
    this.gzip.end();
    await this.done;
    fs.fsyncSync(this.fd);
    return { sha256: this.hash.digest("hex"), sizeBytes: this.bytesWritten, ...footer };
  }

  /** Aborts on failure — destroys the streams without writing a footer. */
  abort(): void {
    this.finished = true;
    try {
      this.gzip.destroy();
    } catch {
      // ignore
    }
  }
}

export interface ReadDumpResult {
  header: DumpHeader;
  footer: DumpFooter;
  statements: number;
}

/**
 * Streams a dump, validating framing as it goes, and hands each statement to
 * `onStatement` in file order. Throws DumpFormatError on any framing problem
 * and propagates gzip/CRC errors (a truncated or corrupt .gz always throws).
 */
export async function readDump(
  filePath: string,
  onStatement: (stmt: DumpStatement, index: number) => void | Promise<void>,
): Promise<ReadDumpResult> {
  const input = fs.createReadStream(filePath);
  const gunzip = zlib.createGunzip();
  let streamError: Error | null = null;
  const rl = readline.createInterface({ input: input.pipe(gunzip), crlfDelay: Infinity });
  // A read or gzip/CRC error never emits 'end', so readline would never close
  // and the for-await below would hang — close it explicitly.
  const onStreamError = (e: Error) => {
    streamError ??= e;
    rl.close();
  };
  input.on("error", onStreamError);
  gunzip.on("error", onStreamError);

  let header: DumpHeader | null = null;
  let footer: DumpFooter | null = null;
  let current: { meta: StatementMeta; lines: string[] } | null = null;
  let index = 0;
  let lineNo = 0;

  try {
    for await (const line of rl) {
      if (streamError) break;
      lineNo++;
      if (lineNo === 1) {
        if (!line.startsWith(HEADER_PREFIX)) throw new DumpFormatError("Missing or unsupported dump header.");
        const parsed = JSON.parse(line.slice(HEADER_PREFIX.length)) as Partial<DumpHeader>;
        if (typeof parsed.backupId !== "string") throw new DumpFormatError("Dump header has no backupId.");
        header = { backupId: parsed.backupId };
        continue;
      }
      if (footer) {
        if (line.trim() !== "") throw new DumpFormatError("Content found after dump footer.");
        continue;
      }
      if (current) {
        if (line === STMT_END) {
          await onStatement({ meta: current.meta, sql: current.lines.join("\n") }, index++);
          current = null;
        } else if (line.startsWith("-- @bitoron")) {
          throw new DumpFormatError(`Unterminated statement before line ${lineNo}.`);
        } else {
          current.lines.push(line);
        }
        continue;
      }
      if (line.startsWith(STMT_PREFIX)) {
        const meta = JSON.parse(line.slice(STMT_PREFIX.length)) as StatementMeta;
        if (!STATEMENT_KINDS.includes(meta.kind)) throw new DumpFormatError(`Unknown statement kind at line ${lineNo}.`);
        current = { meta, lines: [] };
      } else if (line.startsWith(FOOTER_PREFIX)) {
        const parsed = JSON.parse(line.slice(FOOTER_PREFIX.length)) as Partial<DumpFooter>;
        if (typeof parsed.backupId !== "string" || typeof parsed.statements !== "number" || typeof parsed.dataRows !== "number") {
          throw new DumpFormatError("Malformed dump footer.");
        }
        footer = { backupId: parsed.backupId, statements: parsed.statements, dataRows: parsed.dataRows };
      } else if (line.startsWith("-- @bitoron")) {
        throw new DumpFormatError(`Unexpected frame marker at line ${lineNo}.`);
      } else if (line.startsWith("--") || line.trim() === "") {
        // header commentary
      } else {
        throw new DumpFormatError(`SQL outside a statement frame at line ${lineNo}.`);
      }
    }
  } finally {
    rl.close();
  }

  if (streamError) throw streamError;
  if (!header) throw new DumpFormatError("Dump is empty.");
  if (current) throw new DumpFormatError("Dump ended inside a statement (truncated).");
  if (!footer) throw new DumpFormatError("Dump footer missing (truncated or incomplete dump).");
  if (footer.backupId !== header.backupId) throw new DumpFormatError("Dump footer backupId does not match header.");
  if (footer.statements !== index) throw new DumpFormatError("Dump footer statement count does not match the file.");
  return { header, footer, statements: index };
}
