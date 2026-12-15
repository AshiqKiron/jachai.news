import "server-only";

import { getRedisClient } from "@/lib/redis-client";
import { consumeRateLimit, type RateLimitOptions } from "@/lib/route-rate-limit";

/**
 * Fixed-window counter in Redis when REDIS_URL is set; otherwise in-memory fallback.
 * Keys are prefixed so they do not collide with the FastAPI API limiter.
 */
export async function consumeDistributedRateLimit(key: string, options: RateLimitOptions): Promise<boolean> {
  const redis = await getRedisClient();
  if (!redis) {
    return consumeRateLimit(key, options);
  }

  const windowSeconds = Math.max(1, Math.ceil(options.windowMs / 1000));
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - (now % windowSeconds);
  const redisKey = `rl:next:${key}:${windowStart}`;

  try {
    const multi = redis.multi();
    multi.incr(redisKey);
    multi.expire(redisKey, windowSeconds + 1);
    const results = await multi.exec();
    const count = Number(results?.[0] ?? 0);
    if (!Number.isFinite(count)) {
      return consumeRateLimit(key, options);
    }
    return count <= options.max;
  } catch {
    return consumeRateLimit(key, options);
  }
}