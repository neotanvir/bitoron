import fs from "fs";
import path from "path";
import crypto from "crypto";
import { resolveBackupStorageDir } from "./storagePath";

/**
 * Filesystem confinement for everything the backup system writes, reads or
 * deletes. Every path handed to fs by the backup code is produced here, from
 * a validated backup id and a fixed file name — never from caller-supplied
 * path fragments, index files, or database columns directly.
 *
 * Guarantees:
 *   - backup ids match BACKUP_ID_PATTERN (no separators, no dots)
 *   - resolved paths stay inside the (absolute) backup root, checked both
 *     lexically and after resolving symlinks of existing ancestors
 *   - files/directories that are symlinks are rejected, never followed
 *   - the backup root may not live under the Next.js public/ web root
 *   - writes are atomic: temp file in the same directory → fsync → rename
 *   - files are created 0600 and directories 0700 (best effort on Windows)
 */

export class BackupPathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupPathError";
  }
}

/** `bk_20260915T101500Z_1a2b3c4d5e6f` */
export const BACKUP_ID_PATTERN = /^bk_\d{8}T\d{6}Z_[0-9a-f]{12}$/;
export const ARTIFACT_SUFFIX = ".sql.gz";
export const MANIFEST_FILENAME = "manifest.json";

export function generateBackupId(now: Date = new Date()): string {
  const iso = now.toISOString(); // 2026-09-15T10:15:00.123Z
  const stamp = `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
  return `bk_${stamp}_${crypto.randomBytes(6).toString("hex")}`;
}

export function isValidBackupId(id: unknown): id is string {
  return typeof id === "string" && BACKUP_ID_PATTERN.test(id);
}

export function assertBackupId(id: unknown): string {
  if (!isValidBackupId(id)) {
    throw new BackupPathError("Invalid backup id.");
  }
  return id;
}

export function artifactFileName(backupId: string): string {
  return `bitoron_app_${assertBackupId(backupId)}${ARTIFACT_SUFFIX}`;
}

function isInside(root: string, candidate: string): boolean {
  const rel = path.relative(root, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/**
 * Absolute backup root. Refuses a root under the application's public/
 * directory (would make dumps web-downloadable).
 */
export function resolveBackupRoot(customBackupDir?: string): string {
  const root = path.resolve(resolveBackupStorageDir(customBackupDir));
  const publicRoot = path.resolve(process.cwd(), "public");
  if (isInside(publicRoot, root)) {
    throw new BackupPathError("Backup storage directory must not be inside the public web root.");
  }
  return root;
}

function lstatOrNull(p: string): fs.Stats | null {
  try {
    return fs.lstatSync(p);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

/** Creates (if needed) a real directory — never a symlink — with 0700 permissions. */
export function ensureSecureDir(dir: string): void {
  const st = lstatOrNull(dir);
  if (st) {
    if (st.isSymbolicLink()) throw new BackupPathError("Backup directory is a symbolic link; refusing to use it.");
    if (!st.isDirectory()) throw new BackupPathError("Backup directory path exists but is not a directory.");
  } else {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  try {
    fs.chmodSync(dir, 0o700);
  } catch {
    // Windows / restricted filesystems: best effort.
  }
}

/**
 * Resolves `segments` (file/dir NAMES, not paths) under `root` and proves the
 * result is inside root lexically and physically. Existing ancestors are
 * realpath-resolved so a symlinked subdirectory cannot escape the root.
 */
export function resolveInside(root: string, ...segments: string[]): string {
  for (const seg of segments) {
    if (!seg || seg === "." || seg === ".." || seg.includes("/") || seg.includes("\\") || seg.includes("\0") || path.isAbsolute(seg)) {
      throw new BackupPathError("Unsafe path segment rejected.");
    }
  }
  const absRoot = path.resolve(root);
  const target = path.resolve(absRoot, ...segments);
  if (!isInside(absRoot, target) || target === absRoot) {
    throw new BackupPathError("Path escapes the backup directory.");
  }

  const realRoot = fs.existsSync(absRoot) ? fs.realpathSync(absRoot) : absRoot;
  // Walk existing ancestors from the target upward; each existing one must resolve inside root and not be a symlink.
  let cursor = target;
  while (isInside(absRoot, cursor) && cursor !== absRoot) {
    const st = lstatOrNull(cursor);
    if (st) {
      if (st.isSymbolicLink()) throw new BackupPathError("Symbolic links are not allowed inside the backup directory.");
      const real = fs.realpathSync(cursor);
      if (!isInside(realRoot, real)) throw new BackupPathError("Path resolves outside the backup directory.");
    }
    cursor = path.dirname(cursor);
  }
  return target;
}

export function backupDirPath(root: string, backupId: string): string {
  return resolveInside(root, assertBackupId(backupId));
}

export function backupFilePath(root: string, backupId: string, fileName: string): string {
  return resolveInside(root, assertBackupId(backupId), fileName);
}

function fsyncDir(dir: string): void {
  try {
    const fd = fs.openSync(dir, "r");
    try {
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    // Directory fsync is unsupported on Windows; rename is still atomic on NTFS.
  }
}

/** Unique temp path in the same directory as `target` (so rename is atomic). */
export function tempPathFor(target: string): string {
  return path.join(path.dirname(target), `.${path.basename(target)}.tmp-${crypto.randomBytes(6).toString("hex")}`);
}

/** Atomically replaces `target` with `data` (temp → fsync → rename), mode 0600. */
export function atomicWriteFileSync(target: string, data: string | Buffer): void {
  const dir = path.dirname(target);
  const existing = lstatOrNull(target);
  if (existing?.isSymbolicLink()) throw new BackupPathError("Refusing to overwrite a symbolic link.");
  const tmp = tempPathFor(target);
  const fd = fs.openSync(tmp, "wx", 0o600);
  try {
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
  } catch (err) {
    fs.closeSync(fd);
    safeUnlink(tmp);
    throw err;
  }
  fs.closeSync(fd);
  try {
    fs.renameSync(tmp, target);
  } catch (err) {
    safeUnlink(tmp);
    throw err;
  }
  fsyncDir(dir);
}

/** Moves a fully written temp file into place atomically (both in the same directory). */
export function commitTempFile(tmp: string, target: string): void {
  if (path.dirname(tmp) !== path.dirname(target)) throw new BackupPathError("Temp file must be in the target directory.");
  if (lstatOrNull(target)) throw new BackupPathError("Refusing to overwrite an existing backup artifact.");
  try {
    fs.chmodSync(tmp, 0o600);
  } catch {
    // best effort
  }
  fs.renameSync(tmp, target);
  fsyncDir(path.dirname(target));
}

export function safeUnlink(p: string): void {
  try {
    fs.unlinkSync(p);
  } catch {
    // already gone
  }
}

/** Regular-file stat that refuses symlinks. Returns null when missing. */
export function statRegularFile(p: string): fs.Stats | null {
  const st = lstatOrNull(p);
  if (!st) return null;
  if (st.isSymbolicLink()) throw new BackupPathError("Backup artifact is a symbolic link; refusing to read it.");
  if (!st.isFile()) throw new BackupPathError("Backup artifact is not a regular file.");
  return st;
}

/** Streaming sha256 of a regular (non-symlink) file. */
export function sha256OfFile(p: string): Promise<string> {
  statRegularFile(p);
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(p);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

/**
 * Removes ONE v1 backup directory and only the files the v1 pipeline creates
 * in it (artifact, manifest, leftover temp files). Anything unexpected inside
 * makes the removal refuse, so retention can never delete foreign files.
 */
export function removeBackupDirectory(root: string, backupId: string): void {
  const dir = backupDirPath(root, backupId);
  const st = lstatOrNull(dir);
  if (!st) return;
  if (st.isSymbolicLink() || !st.isDirectory()) throw new BackupPathError("Backup directory is not a real directory.");
  const allowed = new Set([artifactFileName(backupId), MANIFEST_FILENAME]);
  const entries = fs.readdirSync(dir);
  for (const name of entries) {
    const isTemp = /^\..+\.tmp-[0-9a-f]{12}$/.test(name);
    if (!allowed.has(name) && !isTemp) {
      throw new BackupPathError(`Unexpected file in backup directory (${name}); refusing to delete it.`);
    }
    const full = resolveInside(root, backupId, name);
    const fst = lstatOrNull(full);
    if (fst && (fst.isSymbolicLink() || !fst.isFile())) {
      throw new BackupPathError("Unexpected non-regular entry in backup directory; refusing to delete it.");
    }
  }
  for (const name of entries) fs.unlinkSync(resolveInside(root, backupId, name));
  fs.rmdirSync(dir);
  fsyncDir(root);
}
