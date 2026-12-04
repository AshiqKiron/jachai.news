import { NextResponse } from "next/server";

import { readFeedPageQuery } from "@/lib/feed-page";
import { getLatestArticlesFeed } from "@/lib/stories";

export async function GET(request: Request) {
  const { limit, offset } = readFeedPageQuery(new URL(request.url).searchParams);
  const feed = await getLatestArticlesFeed(limit, offset);
  return NextResponse.json(feed, {
    headers: {
      "Cache-Control": "public, max-age=30, stale-while-revalidate=120",
    },
  });
}
