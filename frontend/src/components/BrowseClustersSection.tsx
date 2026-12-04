"use client";

import { useState } from "react";

import { LoadMoreButton } from "@/components/LoadMoreButton";
import { StoryFeedCard } from "@/components/StoryFeedCard";
import type { Story } from "@/lib/demo-data";
import { FEED_PAGE_SIZE } from "@/lib/subscription-features";

type Props = {
  initialStories: Story[];
  total: number;
};

export function BrowseClustersSection({ initialStories, total }: Props) {
  const [stories, setStories] = useState(initialStories);
  const [feedTotal, setFeedTotal] = useState(total);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const canLoadMore = stories.length < feedTotal;

  async function loadMore() {
    if (pending || !canLoadMore) return;
    setPending(true);
    setError(false);
    try {
      const response = await fetch(
        `/api/feed/top?limit=${FEED_PAGE_SIZE}&offset=${stories.length}`,
      );
      if (!response.ok) {
        setError(true);
        return;
      }
      const payload = (await response.json()) as {
        stories?: Story[];
        total?: number;
        fromApi?: boolean;
      };
      if (payload.fromApi === false) {
        setError(true);
        return;
      }
      const incoming = payload.stories ?? [];
      const seen = new Set(stories.map((story) => story.slug));
      const extra = incoming.filter((story) => !seen.has(story.slug));
      if (incoming.length === 0 || extra.length === 0) {
        setFeedTotal(stories.length);
        return;
      }
      setStories((current) => [...current, ...extra]);
      if (typeof payload.total === "number") setFeedTotal(payload.total);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <h2 className="mb-3 text-sm font-medium uppercase tracking-widest text-zinc-500">Clusters</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {stories.map((story) => (
          <StoryFeedCard key={story.slug} story={story} />
        ))}
      </div>
      {canLoadMore ? <LoadMoreButton pending={pending} onClick={() => void loadMore()} /> : null}
      {error ? (
        <p className="mt-2 text-center text-sm text-zinc-500">Couldn&apos;t load more stories.</p>
      ) : null}
    </section>
  );
}
