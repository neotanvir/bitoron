// Client-safe surface only. `registry.ts`, `service.ts`, and `providers/*`
// touch a provider SDK and/or Prisma — server-only, import them directly
// from a Server Action or Server Component, never through this barrel.
export * from "./types";
export * from "./resolver";
