/**
 * Server-side Environment Variable Validation for Bitoron.bd.
 * Ensures the application fails fast at startup if critical production variables are missing.
 */

export interface EnvConfig {
  DATABASE_URL: string;
  DIRECT_URL: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  NODE_ENV: "development" | "production" | "test";
  PORT: number;
}

function getEnvVar(key: string, fallback?: string): string {
  const value = process.env[key] ?? fallback;
  if (!value) {
    throw new Error(
      `[EnvValidationError] Critical environment variable "${key}" is missing. ` +
        `Please check your .env file or deployment environment settings.`
    );
  }
  return value;
}

export function validateEnv(): EnvConfig {
  const isProd = process.env.NODE_ENV === "production";

  return {
    DATABASE_URL: getEnvVar("DATABASE_URL"),
    DIRECT_URL: getEnvVar("DIRECT_URL", process.env.DATABASE_URL),
    BETTER_AUTH_SECRET: getEnvVar(
      "BETTER_AUTH_SECRET",
      isProd ? undefined : "bitoron_dev_secret_key_change_in_production_32chars"
    ),
    BETTER_AUTH_URL: getEnvVar("BETTER_AUTH_URL", "http://localhost:3000"),
    NODE_ENV: (process.env.NODE_ENV as EnvConfig["NODE_ENV"]) || "development",
    PORT: Number(process.env.PORT || 3000),
  };
}

/** Validated environment singleton. Accessing this evaluates environment completeness. */
export const env = validateEnv();
