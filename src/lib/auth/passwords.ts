if (typeof window !== "undefined") {
  throw new Error("This module is server-only and cannot be executed in the browser.");
}
import * as bcrypt from "bcryptjs";

let argon2Module: typeof import("argon2") | null = null;
try {
  // Try importing argon2 native bindings dynamically
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  argon2Module = require("argon2");
} catch {
  argon2Module = null;
}

/**
 * Hashes a plaintext password securely. Uses Argon2id as primary hasher
 * with fallback to bcryptjs (cost factor 12) if native binaries are uncompiled.
 */
export async function hashPassword(password: string): Promise<string> {
  if (argon2Module) {
    return argon2Module.hash(password, { type: argon2Module.argon2id });
  }
  return bcrypt.hash(password, 12);
}

/**
 * Verifies a plaintext password against a stored hash string.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (argon2Module && hash.startsWith("$argon2")) {
    try {
      return await argon2Module.verify(hash, password);
    } catch {
      return false;
    }
  }
  return bcrypt.compare(password, hash);
}
