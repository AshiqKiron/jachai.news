import "server-only";

const CHECKOUT_WINDOW_MS = 15 * 60 * 1000;
const CHECKOUT_MAX_PER_WINDOW = 8;

type Bucket = { count: number; windowStart: number };

const checkoutBuckets = new Map<string, Bucket>();

/** Per-user sliding window (best-effort on a single serverless instance). */
export function consumeBillingCheckoutAttempt(userId: string): boolean {
  const now = Date.now();
  const existing = checkoutBuckets.get(userId);
  if (!existing || now - existing.windowStart > CHECKOUT_WINDOW_MS) {
    checkoutBuckets.set(userId, { count: 1, windowStart: now });
    return true;
  }
  if (existing.count >= CHECKOUT_MAX_PER_WINDOW) {
    return false;
  }
  existing.count += 1;
  return true;
}