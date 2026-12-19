// Small in-memory sliding-window rate limiter.
// Best effort: each server instance keeps its own counts (Vercel may run a few),
// which is enough to stop one visitor or script from draining the Twitch quota.

export interface RateLimitResult {
  ok: boolean;
  /** Seconds until the oldest request in the window expires (when !ok). */
  retryAfter: number;
  remaining: number;
}

export function createRateLimiter(opts: {
  limit: number;
  windowMs: number;
  maxKeys?: number;
  now?: () => number;
}) {
  const { limit, windowMs, maxKeys = 10_000, now = Date.now } = opts;
  const hits = new Map<string, number[]>();

  return function check(key: string): RateLimitResult {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((ts) => t - ts < windowMs);

    if (recent.length >= limit) {
      hits.set(key, recent);
      return { ok: false, retryAfter: Math.max(1, Math.ceil((recent[0] + windowMs - t) / 1000)), remaining: 0 };
    }

    recent.push(t);
    hits.delete(key); // re-insert so Map order tracks recency
    hits.set(key, recent);
    if (hits.size > maxKeys) {
      // Drop the least recently seen key to cap memory.
      const oldest = hits.keys().next().value;
      if (oldest !== undefined) hits.delete(oldest);
    }
    return { ok: true, retryAfter: 0, remaining: limit - recent.length };
  };
}