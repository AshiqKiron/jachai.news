import "server-only";

type Bucket = { count: number; windowStart: number };

const buckets = new Map<string, Bucket>();

export type RateLimitOptions = {
  windowMs: number;
  max: number;
};

/** Best-effort per-key sliding window (single serverless instance). */
export function consumeRateLimit(key: string, options: RateLimitOptions): boolean {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now - existing.windowStart > options.windowMs) {
    buckets.set(key, { count: 1, windowStart: now });
    pruneBuckets(now, options.windowMs);
    return true;
  }
  if (existing.count >= options.max) {
    return false;
  }
  existing.count += 1;
  return true;
}

function pruneBuckets(now: number, windowMs: number): void {
  if (buckets.size <= 5_000) return;
  const cutoff = now - windowMs * 2;
  for (const [key, bucket] of buckets) {
    if (bucket.windowStart < cutoff) {
      buckets.delete(key);
    }
  }
}