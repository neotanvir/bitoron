import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Build-time only — never call from request-handling code. `next.config.ts`
 * is the sole caller; the resolved values are threaded to the rest of the
 * app via its `env` config so nothing else needs to shell out to git or
 * touch the filesystem at runtime.
 */
export function getBuildCommit(): string {
  try {
    const sha = execSync("git rev-parse --short HEAD", {
      cwd: process.cwd(),
      encoding: "utf8",
    }).trim();
    return sha || "unknown";
  } catch {
    return "unknown";
  }
}

export function getAppVersion(): string {
  try {
    const pkgPath = path.join(process.cwd(), "package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { version?: string };
    return pkg.version ?? "unknown";
  } catch {
    return "unknown";
  }
}
