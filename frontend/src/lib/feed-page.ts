import { FEED_PAGE_SIZE } from "@/lib/subscription-features";

const MAX_FEED_OFFSET = 50_000;

export function readFeedPageQuery(searchParams: URLSearchParams): { limit: number; offset: number } {
  const rawLimit = Number(searchParams.get("limit") ?? FEED_PAGE_SIZE);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.floor(rawLimit), 1), FEED_PAGE_SIZE)
    : FEED_PAGE_SIZE;
  const rawOffset = Number(searchParams.get("offset") ?? 0);
  const offset = Number.isFinite(rawOffset)
    ? Math.min(Math.max(Math.floor(rawOffset), 0), MAX_FEED_OFFSET)
    : 0;
  return { limit, offset };
}
