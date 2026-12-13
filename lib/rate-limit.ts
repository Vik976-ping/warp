/**
 * Tiny in-memory sliding-window rate limiter.
 * State lives in the process, so on serverless platforms it is per instance
 * (best effort); behind Docker / a single Node server it is exact.
 */
const hits = new Map<string, number[]>();
const MAX_KEYS = 10_000;

export interface RateLimitResult {
  ok: boolean;
  /** Seconds until another request is allowed (only when ok is false). */
  retryAfter: number;
}

export function checkRateLimit(key: string, limit: number, windowMs = 60_000, now = Date.now()): RateLimitResult {
  if (!Number.isFinite(limit) || limit <= 0) return { ok: true, retryAfter: 0 };

  if (hits.size > MAX_KEYS) {
    for (const [k, times] of hits) {
      if (times.every((t) => t <= now - windowMs)) hits.delete(k);
    }
    if (hits.size > MAX_KEYS) hits.clear();
  }

  const recent = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return { ok: false, retryAfter: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
  }
  recent.push(now);
  hits.set(key, recent);
  return { ok: true, retryAfter: 0 };
}

export function clientIp(req: Request): string {
  const h = req.headers;
  const forwarded = h.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean);
  return h.get('cf-connecting-ip') || h.get('x-real-ip') || forwarded?.[forwarded.length - 1] || 'unknown';
}
