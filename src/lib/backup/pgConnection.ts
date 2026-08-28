/**
 * Splits a Postgres connection string into a credential-free URL (safe to
 * pass as a child-process command-line argument, e.g. `--dbname="..."`)
 * and the password separately, to be passed via the `PGPASSWORD`
 * environment variable instead.
 *
 * Why this matters even though the error-message leak is already fixed
 * separately: a command-line argument is visible to *other processes on
 * the same machine* for as long as the child process is alive — `tasklist
 * /v`, `wmic process get commandline`, Process Explorer, Task Manager's
 * command-line column, `ps -ef` — regardless of whether that invocation
 * ever fails or what ends up in its error message. libpq (pg_dump,
 * pg_restore, psql) supports PGPASSWORD specifically so callers don't have
 * to embed a password in the connection string at all.
 *
 * Pure function, no imports beyond the language itself — trivially
 * unit-testable and safe to reuse from both scripts/db-backup.ts and
 * scripts/db-restore.ts.
 */
export function splitConnectionCredential(connectionString: string): { credentialFreeUrl: string; password: string } {
  const parsed = new URL(connectionString);
  const password = decodeURIComponent(parsed.password);
  parsed.password = "";
  return { credentialFreeUrl: parsed.toString(), password };
}
