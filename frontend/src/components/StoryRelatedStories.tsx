"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ArticleImage } from "@/components/ArticleImage";
import { resolveStoryLeadImageUrl } from "@/lib/article-image-url";
import { readTopStoriesCache } from "@/lib/client-story-cache";
import type { Story } from "@/lib/demo-data";
import { HOME_TOP_STORIES_LIMIT } from "@/lib/subscription-features";
import { storyMatchesTopic, topicIdForStory } from "@/lib/story-topics";

type Props = {
  story: Story;
  limit?: number;
};

function pickRelatedStories(pool: Story[], current: Story, limit: number): Story[] {
  const topicId = topicIdForStory(current);
  const others = pool.filter((item) => item.slug !== current.slug);
  const sameTopic = others.filter((item) => storyMatchesTopic(item, topicId));
  const different = others.filter((item) => !storyMatchesTopic(item, topicId));
  return [...sameTopic, ...different].slice(0, limit);
}

export function StoryRelatedStories({ story, limit = 5 }: Props) {
  const [pool, setPool] = useState<Story[]>(() => {
    const cached = readTopStoriesCache();
    return cached?.stories ?? [];
  });

  useEffect(() => {
    const cached = readTopStoriesCache();
    if (cached?.stories.length) {
      setPool(cached.stories);
    }

    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/feed/top?limit=${HOME_TOP_STORIES_LIMIT}&offset=0`);
        if (!response.ok || cancelled) return;
        const payload = (await response.json()) as { stories?: Story[] };
        if (cancelled || !payload.stories?.length) return;
        setPool(payload.stories);
      } catch {
        /* keep cache */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const related = useMemo(() => pickRelatedStories(pool, story, limit), [pool, story, limit]);

  if (related.length === 0) {
    return null;
  }

  return (
    <section className="editorial-card p-4" aria-labelledby="story-related-title">
      <h2 id="story-related-title" className="editorial-kicker">
        Related · <span className="font-bengali normal-case">সম্পর্কিত</span>
      </h2>
      <ul className="mt-4 space-y-3">
        {related.map((item) => {
          const image = resolveStoryLeadImageUrl(item);
          return (
            <li key={item.slug}>
              <Link
                href={`/story/${item.slug}`}
                className="group flex gap-3 rounded-md transition hover:bg-zinc-50 dark:hover:bg-neutral-800/50"
              >
                <ArticleImage
                  src={image}
                  alt=""
                  className="h-14 w-20 shrink-0 rounded-md object-cover"
                />
                <div className="min-w-0 flex-1 py-0.5">
                  <p className="story-title-bn text-sm leading-snug text-zinc-900 group-hover:text-accent dark:text-zinc-100">
                    {item.titleBn}
                  </p>
                  <p className="mt-1 font-bengali text-[11px] text-zinc-500">
                    {item.articles.length} উৎস
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 border-t border-zinc-200 pt-3 text-center dark:border-neutral-700">
        <Link href="/browse" className="font-bengali text-sm text-zinc-600 hover:text-accent">
          আরও খবর · More stories
        </Link>
      </p>
    </section>
  );
}