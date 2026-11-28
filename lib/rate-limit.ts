/**
 * Small in-memory rate limiter for public and login endpoints.
 *
 * Counters live in the memory of one Node.js process, which matches the
 * single-process deployment described in the README. If the site is ever run on
 * several instances, move this to a shared store (for example Redis or a
 * database table) or add limits in the reverse proxy as well.
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const maxTrackedKeys = 10_000;

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitResult {
  if (buckets.size > maxTrackedKeys) {
    for (const [name, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(name);
    // If every tracked key is still active, start over rather than grow without bound.
    if (buckets.size > maxTrackedKeys) buckets.clear();
  }

  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (current.count >= limit) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  current.count += 1;
  return { ok: true };
}

/**
 * Best-effort client address. Behind a reverse proxy (Nginx, Vercel) the proxy
 * appends the real client address to X-Forwarded-For, so the last entry is the
 * one that cannot be forged by the visitor.
 */
export function clientAddress(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((part) => part.trim()).filter(Boolean);
  if (forwarded?.length) return forwarded[forwarded.length - 1];
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Test helper: forget all counters. */
export function resetRateLimits() {
  buckets.clear();
}
