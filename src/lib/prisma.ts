import { PrismaClient } from "@prisma/client";

/**
 * Singleton PrismaClient instance.
 * IMPORTANT: This module MUST ONLY be imported by repository implementation files
 * under `src/lib/repositories/prisma/`. Services and UI components must NEVER
 * import PrismaClient directly.
 */

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export function getPrismaClient(): PrismaClient | null {
  if (!process.env.DATABASE_URL) {
    return null;
  }
  if (!globalForPrisma.prisma) {
    try {
      globalForPrisma.prisma = new PrismaClient();
    } catch {
      return null;
    }
  }
  return globalForPrisma.prisma;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrismaClient();
    if (!client) {
      throw new Error(`PrismaClient operation attempted without DATABASE_URL configured.`);
    }
    const val = (client as unknown as Record<string | symbol, unknown>)[prop];
    return typeof val === "function" ? val.bind(client) : val;
  },
});
