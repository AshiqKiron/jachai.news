import { NextResponse } from "next/server";

import { etagForStories, ifNoneMatchMatches } from "@/lib/feed-etag";
import { readFeedPageQuery } from "@/lib/feed-page";
import { getTopStories } from "@/lib/stories";

export async function GET(request: Request) {
  const { limit, offset } = readFeedPageQuery(new URL(request.url).searchParams);
  const feed = await getTopStories(limit, offset);
  const etag = etagForStories(feed.stories);

  if (ifNoneMatchMatches(request.headers.get("if-none-match"), etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "public, max-age=30, stale-while-revalidate=120",
      },
    });
  }

  return NextResponse.json(feed, {
    headers: {
      ETag: etag,
      "Cache-Control": "public, max-age=30, stale-while-revalidate=120",
    },
  });
}
