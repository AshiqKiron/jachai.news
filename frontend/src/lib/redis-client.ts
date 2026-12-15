import "server-only";

import { createClient } from "redis";

type RedisConnection = ReturnType<typeof createClient>;

let client: RedisConnection | null = null;
let connectPromise: Promise<RedisConnection | null> | null = null;

/** Shared Redis connection for server route handlers (uses REDIS_URL). */
export async function getRedisClient(): Promise<RedisConnection | null> {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;

  if (client?.isOpen) return client;

  if (!connectPromise) {
    connectPromise = (async () => {
      try {
        const next = createClient({ url });
        next.on("error", () => {
          // Avoid crashing the Node process on transient broker errors.
        });
        await next.connect();
        client = next;
        return client;
      } catch {
        client = null;
        return null;
      } finally {
        connectPromise = null;
      }
    })();
  }

  return connectPromise;
}