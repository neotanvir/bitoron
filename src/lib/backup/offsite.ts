import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Writable } from "stream";
import SftpClient from "ssh2-sftp-client";
import { sanitizeRestoreErrorMessage } from "./sanitizeError";
import { assertBackupId } from "./paths";

/**
 * Hostinger SFTP offsite copies — ONE canonical configuration used by both
 * the uploader and every status display, so "Configured" can never disagree
 * with what the uploader actually does.
 *
 * Canonical variables:
 *   HOSTINGER_SFTP_ENABLED      "false"/"0"/"no"/"off" disables; unset = enabled when configured
 *   HOSTINGER_SFTP_HOST         required
 *   HOSTINGER_SFTP_PORT         default 65002
 *   HOSTINGER_SFTP_USER         required
 *   HOSTINGER_SFTP_PASSWORD     required unless HOSTINGER_SFTP_PRIVATE_KEY is set
 *   HOSTINGER_SFTP_PRIVATE_KEY  alternative to password
 *   HOSTINGER_SFTP_PATH         absolute remote base directory, default /backups
 * Legacy aliases still honoured (and reported as issues): HOSTINGER_SFTP_USERNAME,
 * HOSTINGER_SFTP_PASS.
 *
 * "Configured" only means the configuration is complete. Whether offsite
 * copies actually exist is recorded per backup (BackupRecord.offsiteStatus)
 * from a real upload that was verified by remote size AND remote sha256.
 */

export type OffsiteConfigState = "NOT_CONFIGURED" | "DISABLED" | "INCOMPLETE" | "CONFIGURED";

export interface OffsiteConfig {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKey?: string;
  basePath: string;
}

export interface OffsiteConfigResolution {
  state: OffsiteConfigState;
  config: OffsiteConfig | null;
  /** Human-readable, credential-free configuration problems/notes. */
  issues: string[];
}

export function resolveOffsiteConfig(env: Record<string, string | undefined> = process.env): OffsiteConfigResolution {
  const v = (k: string) => env[k]?.trim() || undefined;
  const issues: string[] = [];
  const host = v("HOSTINGER_SFTP_HOST");
  let username = v("HOSTINGER_SFTP_USER");
  if (!username && v("HOSTINGER_SFTP_USERNAME")) {
    username = v("HOSTINGER_SFTP_USERNAME");
    issues.push("HOSTINGER_SFTP_USERNAME is a legacy name — rename it to HOSTINGER_SFTP_USER.");
  }
  let password = v("HOSTINGER_SFTP_PASSWORD");
  if (!password && v("HOSTINGER_SFTP_PASS")) {
    password = v("HOSTINGER_SFTP_PASS");
    issues.push("HOSTINGER_SFTP_PASS is a legacy name — rename it to HOSTINGER_SFTP_PASSWORD.");
  }
  const privateKey = v("HOSTINGER_SFTP_PRIVATE_KEY");
  const enabledRaw = v("HOSTINGER_SFTP_ENABLED");
  const anyConfig = Boolean(host || username || password || privateKey || v("HOSTINGER_SFTP_PATH"));

  if (enabledRaw && /^(false|0|no|off)$/i.test(enabledRaw)) {
    return { state: "DISABLED", config: null, issues };
  }
  if (!anyConfig) {
    return { state: "NOT_CONFIGURED", config: null, issues };
  }

  if (!host) issues.push("HOSTINGER_SFTP_HOST is not set.");
  if (!username) issues.push("HOSTINGER_SFTP_USER is not set.");
  if (!password && !privateKey) issues.push("Neither HOSTINGER_SFTP_PASSWORD nor HOSTINGER_SFTP_PRIVATE_KEY is set.");

  const portRaw = v("HOSTINGER_SFTP_PORT");
  const port = portRaw ? Number(portRaw) : 65002;
  if (!Number.isInteger(port) || port < 1 || port > 65535) issues.push("HOSTINGER_SFTP_PORT is not a valid port.");

  const basePath = v("HOSTINGER_SFTP_PATH") ?? "/backups";
  if (!isSafeRemoteBase(basePath)) issues.push("HOSTINGER_SFTP_PATH must be an absolute path without '..' segments.");

  const complete = host && username && (password || privateKey) && Number.isInteger(port) && port >= 1 && port <= 65535 && isSafeRemoteBase(basePath);
  if (!complete) return { state: "INCOMPLETE", config: null, issues };

  return { state: "CONFIGURED", config: { host: host!, port, username: username!, password, privateKey, basePath }, issues };
}

function isSafeRemoteBase(p: string): boolean {
  if (!p.startsWith("/") || p.includes("\0") || p.includes("\\")) return false;
  return !p.split("/").some((seg) => seg === "..");
}

/** Remote filesystem operations the uploader needs. Implemented over SFTP in production and faked in tests. */
export interface RemoteFs {
  connect(): Promise<void>;
  mkdirp(dir: string): Promise<void>;
  exists(remotePath: string): Promise<boolean>;
  put(localPath: string, remotePath: string): Promise<void>;
  size(remotePath: string): Promise<number>;
  sha256(remotePath: string): Promise<string>;
  rename(from: string, to: string): Promise<void>;
  remove(remotePath: string): Promise<void>;
  end(): Promise<void>;
}

export function createSftpRemoteFs(config: OffsiteConfig): RemoteFs {
  const client = new SftpClient();
  return {
    connect: async () => {
      await client.connect({
        host: config.host,
        port: config.port,
        username: config.username,
        readyTimeout: 20000,
        ...(config.privateKey ? { privateKey: config.privateKey } : { password: config.password }),
      });
    },
    mkdirp: async (dir) => {
      if (!(await client.exists(dir))) await client.mkdir(dir, true);
    },
    exists: async (p) => Boolean(await client.exists(p)),
    put: async (local, remote) => {
      await client.fastPut(local, remote);
    },
    size: async (p) => (await client.stat(p)).size as number,
    sha256: async (p) => {
      const hash = crypto.createHash("sha256");
      const sink = new Writable({
        write(chunk, _enc, cb) {
          hash.update(chunk);
          cb();
        },
      });
      await client.get(p, sink);
      return hash.digest("hex");
    },
    rename: async (from, to) => {
      await client.rename(from, to);
    },
    remove: async (p) => {
      await client.delete(p, true);
    },
    end: async () => {
      try {
        await client.end();
      } catch {
        // ignore
      }
    },
  };
}

export interface OffsiteFile {
  localPath: string;
  sha256: string;
  sizeBytes: number;
}

export interface OffsiteUploadResult {
  status: "UPLOADED_VERIFIED" | "FAILED";
  remoteDir: string | null;
  files: Array<{ name: string; sizeBytes: number; sha256: string }>;
  error: string | null;
}

function sanitizeOffsiteError(err: unknown, config: OffsiteConfig): string {
  let message = sanitizeRestoreErrorMessage(err);
  for (const secret of [config.password, config.privateKey]) {
    if (secret) message = message.split(secret).join("****");
  }
  return message.slice(0, 500);
}

async function withRetries<T>(attempts: number, fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
  throw lastError;
}

/**
 * Uploads every file of one backup into `<basePath>/<backupId>/`.
 * Each file: upload to `<name>.partial` → verify remote size and remote
 * sha256 (re-read from the server) → rename to its final name. An existing
 * final file is never overwritten; it is accepted only if its sha256 matches.
 * Any failure yields status FAILED with a credential-free error.
 */
export async function uploadBackupOffsite(params: {
  remote: RemoteFs;
  config: OffsiteConfig;
  backupId: string;
  files: OffsiteFile[];
  attemptsPerFile?: number;
}): Promise<OffsiteUploadResult> {
  const backupId = assertBackupId(params.backupId);
  const remoteDir = path.posix.join(params.config.basePath, backupId);
  const done: OffsiteUploadResult["files"] = [];
  let connected = false;
  try {
    await params.remote.connect();
    connected = true;
    await params.remote.mkdirp(remoteDir);
    for (const file of params.files) {
      const name = path.basename(file.localPath);
      if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new Error("Unsafe offsite file name.");
      const finalPath = path.posix.join(remoteDir, name);
      const partialPath = `${finalPath}.partial`;
      await withRetries(params.attemptsPerFile ?? 3, async () => {
        if (await params.remote.exists(finalPath)) {
          const existingSha = await params.remote.sha256(finalPath);
          if (existingSha !== file.sha256) throw new Error(`Remote ${name} already exists with different content; refusing to overwrite.`);
          return;
        }
        await params.remote.put(file.localPath, partialPath);
        const remoteSize = await params.remote.size(partialPath);
        if (remoteSize !== file.sizeBytes) throw new Error(`Remote size mismatch for ${name} (${remoteSize} ≠ ${file.sizeBytes}).`);
        const remoteSha = await params.remote.sha256(partialPath);
        if (remoteSha !== file.sha256) throw new Error(`Remote SHA-256 mismatch for ${name}.`);
        await params.remote.rename(partialPath, finalPath);
        const finalSize = await params.remote.size(finalPath);
        if (finalSize !== file.sizeBytes) throw new Error(`Remote size changed after rename for ${name}.`);
      });
      done.push({ name, sizeBytes: file.sizeBytes, sha256: file.sha256 });
    }
    return { status: "UPLOADED_VERIFIED", remoteDir, files: done, error: null };
  } catch (err) {
    return { status: "FAILED", remoteDir, files: done, error: sanitizeOffsiteError(err, params.config) };
  } finally {
    if (connected) await params.remote.end();
  }
}

/** Mirrors the append-only restore log to `<basePath>/logs/restore_log.jsonl` (verified by sha256). */
export async function mirrorRestoreLogOffsite(params: {
  remote: RemoteFs;
  config: OffsiteConfig;
  localLogPath: string;
}): Promise<{ ok: boolean; error: string | null }> {
  if (!fs.existsSync(params.localLogPath)) return { ok: true, error: null };
  const remoteDir = path.posix.join(params.config.basePath, "logs");
  const finalPath = path.posix.join(remoteDir, "restore_log.jsonl");
  const partialPath = `${finalPath}.partial`;
  const data = fs.readFileSync(params.localLogPath);
  const sha = crypto.createHash("sha256").update(data).digest("hex");
  let connected = false;
  try {
    await params.remote.connect();
    connected = true;
    await params.remote.mkdirp(remoteDir);
    await params.remote.put(params.localLogPath, partialPath);
    if ((await params.remote.sha256(partialPath)) !== sha) throw new Error("Remote restore log SHA-256 mismatch.");
    if (await params.remote.exists(finalPath)) await params.remote.remove(finalPath);
    await params.remote.rename(partialPath, finalPath);
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: sanitizeOffsiteError(err, params.config) };
  } finally {
    if (connected) await params.remote.end();
  }
}
