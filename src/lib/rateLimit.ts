/**
 * Minimal in-process fixed-window rate limiter for PUBLIC server actions.
 *
 * Scope note: Better Auth's own limiter (see betterAuth.ts `rateLimit`) only
 * covers `/api/auth/*` routes — server actions like the login identifier
 * lookup and the registration conflict pre-check sit entirely outside it and
 * were previously unthrottled account-enumeration oracles. This helper
 * closes that gap. Counters are per-process memory: they reset on restart
 * and are not shared across instances — acceptable for blunting bulk
 * probing, while the durable database-backed limiter handles the auth
 * endpoints themselves.
 *
 * Everything here is pure (no next/headers import) so the regression suite
 * can exercise it directly; callers supply the client IP from request
 * headers (see resolveClientIp).
 */

export interface RateLimitRule {
  /** Window size in seconds. */
  window: number;
  /** Max requests allowed per window. */
  max: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  /** Seconds until the window resets; only meaningful when blocked. */
  retryAfter: number;
}

interface BucketEntry {
  count: number;
  lastRequest: number;
}

/** Same counting semantics as Better Auth's memory store: inactivity window. */
const buckets = new Map<string, BucketEntry>();

/** Guard rail against unbounded growth from key-spoofing IPs. */
const MAX_TRACKED_KEYS = 10_000;

function prune(now: number) {
  for (const [key, entry] of buckets) {
    if (now - entry.lastRequest > 60 * 60 * 1000) buckets.delete(key);
  }
  if (buckets.size <= MAX_TRACKED_KEYS) return;
  const overflow = buckets.size - MAX_TRACKED_KEYS;
  let removed = 0;
  for (const key of buckets.keys()) {
    buckets.delete(key);
    if (++removed >= overflow) break;
  }
}

/**
 * Consume one request from the bucket identified by `key` and report whether
 * it fits the rule. Mirrors Better Auth's memory-limiter behavior: the count
 * resets after a full window passes with no request for that key.
 */
export function checkRateLimit(
  key: string,
  rule: RateLimitRule,
  now: number = Date.now(),
): RateLimitDecision {
  const windowMs = rule.window * 1000;
  const entry = buckets.get(key);
  prune(now);

  if (!entry || now - entry.lastRequest > windowMs) {
    buckets.set(key, { count: 1, lastRequest: now });
    return { allowed: true, retryAfter: 0 };
  }

  if (entry.count >= rule.max) {
    return {
      allowed: false,
      retryAfter: Math.ceil((entry.lastRequest + windowMs - now) / 1000),
    };
  }

  entry.count += 1;
  entry.lastRequest = now;
  return { allowed: true, retryAfter: 0 };
}

/** Test-only: clear all counters between suites. */
export function resetRateLimitsForTests() {
  buckets.clear();
}

const IPV4_PRIVATE = [
  /^10\./, // 10.0.0.0/8
  /^172\.(1[6-9]|2\d|3[01])\./, // 172.16.0.0/12
  /^192\.168\./, // 192.168.0.0/16
  /^127\./, // loopback
  /^169\.254\./, // link-local
];

function isPrivateIp(ip: string): boolean {
  const v4 = ip.toLowerCase();
  // Unwrap IPv4-mapped IPv6 (::ffff:192.0.2.1) so it is judged as IPv4.
  const mapped = v4.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const candidate = mapped ? mapped[1] : v4;

  if (mapped || /^\d+\.\d+\.\d+\.\d+$/.test(candidate)) {
    return IPV4_PRIVATE.some((re) => re.test(candidate));
  }
  // IPv6: loopback, link-local (fe80::/10), unique-local (fc00::/7).
  return (
    candidate === "::1" ||
    candidate.startsWith("fe80:") ||
    candidate.startsWith("fc") ||
    candidate.startsWith("fd")
  );
}

function isValidIp(ip: string): boolean {
  const v4 = ip.toLowerCase();
  const mapped = v4.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const candidate = mapped ? mapped[1] : v4;
  if (mapped) return true;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(candidate)) {
    return candidate.split(".").every((octet) => {
      const n = Number(octet);
      return Number.isInteger(n) && n >= 0 && n <= 255;
    });
  }
  // Pragmatic IPv6 sanity: hex groups and at most one "::".
  if (!/^[0-9a-f:]+$/.test(candidate)) return false;
  return candidate.includes(":") && (candidate.match(/::/g) ?? []).length <= 1;
}

/**
 * Resolve the caller's client IP from a `x-forwarded-for` header value using
 * the same rightmost-untrusted walk as Better Auth's `trustedProxies`
 * handling: proxies append the address they saw, so scanning from the right
 * and skipping private/loopback (our own proxy hops) yields the first public
 * address — the hardest entry for the client to forge. Falls back to
 * `fallbackIp` (e.g. x-real-ip) or "unknown".
 */
export function resolveClientIp(xff: string | null | undefined, fallbackIp?: string | null): string {
  if (typeof xff === "string" && xff.trim()) {
    const chain = xff
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    for (let i = chain.length - 1; i >= 0; i--) {
      const ip = chain[i];
      if (!ip || !isValidIp(ip)) continue;
      if (isPrivateIp(ip)) continue; // trusted proxy hop
      return ip;
    }
    // All entries private/invalid (e.g. direct localhost access) — use the
    // rightmost valid one so local callers still get a stable bucket key.
    for (let i = chain.length - 1; i >= 0; i--) {
      if (chain[i] && isValidIp(chain[i])) return chain[i];
    }
  }
  if (fallbackIp && fallbackIp.trim()) return fallbackIp.trim();
  return "unknown";
}
