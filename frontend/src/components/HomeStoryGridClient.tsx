"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";

import { HomeArchiveLink, HomeStoriesSectionTitle } from "@/components/HomeArchiveLink";
import { HomeTopicFilter } from "@/components/HomeTopicFilter";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { PaywallModal } from "@/components/PaywallModal";
import { StoryFeedCard } from "@/components/StoryFeedCard";
import {
  isTopStoriesCacheFresh,
  mergeStoryLists,
  readTopStoriesCache,
  writeTopStoriesCache,
} from "@/lib/client-story-cache";
import { hydrateClientStories } from "@/lib/client-story-hydrate";
import { DEMO_STORIES, getStoryBySlug, TAKEN_DOWN_PREVIEW_SLUG, type Story } from "@/lib/demo-data";
import {
  FOLLOWED_STORIES_CHANGED_EVENT,
  readFollowedStorySlugs,
  toggleStoryFollowed,
} from "@/lib/followed-stories";
import { HOME_TOP_STORIES_LIMIT } from "@/lib/subscription-features";
import { FIRST_HEADLINE_PREVIEW_SLUG } from "@/lib/first-headline";
import { WALKBACK_PREVIEW_SLUG } from "@/lib/walkback-line";
import { etagFromContentFingerprint } from "@/lib/feed-etag";
import {
  parseStoryTopicId,
  storyMatchesTopic,
  visibleTopicIdsForStories,
  type StoryTopicId,
} from "@/lib/story-topics";

function withWalkbackPreview(stories: Story[]): Story[] {
  const preview = getStoryBySlug(WALKBACK_PREVIEW_SLUG);
  if (!preview) return stories;
  return [preview, ...stories.filter((story) => story.slug !== WALKBACK_PREVIEW_SLUG)];
}

function withFirstHeadlinePreview(stories: Story[]): Story[] {
  const preview = getStoryBySlug(FIRST_HEADLINE_PREVIEW_SLUG);
  if (!preview) return stories;
  return [preview, ...stories.filter((story) => story.slug !== FIRST_HEADLINE_PREVIEW_SLUG)];
}

function withVaultPreview(stories: Story[]): Story[] {
  const preview = getStoryBySlug(TAKEN_DOWN_PREVIEW_SLUG);
  if (!preview) return stories;
  return [preview, ...stories.filter((story) => story.slug !== TAKEN_DOWN_PREVIEW_SLUG)];
}

function withPinnedPreviews(stories: Story[]): Story[] {
  return withFirstHeadlinePreview(withVaultPreview(withWalkbackPreview(stories)));
}

const INITIAL_STORIES = hydrateClientStories(
  withPinnedPreviews(DEMO_STORIES.slice(0, HOME_TOP_STORIES_LIMIT)),
);

export function HomeStoryGridClient() {
  const searchParams = useSearchParams();
  const [stories, setStories] = useState<Story[]>(INITIAL_STORIES);
  const [activeTopicId, setActiveTopicId] = useState<StoryTopicId>("all");
  const [isPro, setIsPro] = useState(false);
  const [proKnown, setProKnown] = useState(false);
  const [followedSlugs, setFollowedSlugs] = useState<string[]>([]);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [feedTotal, setFeedTotal] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);

  useLayoutEffect(() => {
    const cached = readTopStoriesCache();
    if (cached?.stories.length) {
      setStories(cached.stories);
      if (typeof cached.total === "number") setFeedTotal(cached.total);
    }
    setFollowedSlugs(readFollowedStorySlugs());
  }, []);

  useEffect(() => {
    const syncFollowed = () => setFollowedSlugs(readFollowedStorySlugs());
    window.addEventListener(FOLLOWED_STORIES_CHANGED_EVENT, syncFollowed);
    return () => window.removeEventListener(FOLLOWED_STORIES_CHANGED_EVENT, syncFollowed);
  }, []);

  useEffect(() => {
    const fromUrl = parseStoryTopicId(searchParams.get("topic"));
    if (fromUrl && fromUrl !== "all") {
      setActiveTopicId(fromUrl);
    }
  }, [searchParams]);

  useEffect(() => {
    const cached = readTopStoriesCache();
    if (
      cached &&
      isTopStoriesCacheFresh(cached.fetchedAt) &&
      cached.stories.length >= HOME_TOP_STORIES_LIMIT &&
      typeof cached.total === "number"
    ) {
      return;
    }

    let cancelled = false;
    setRefreshing(true);

    void (async () => {
      try {
        const response = await fetch(`/api/feed/top?limit=${HOME_TOP_STORIES_LIMIT}&offset=0`, {
          headers: cached?.fingerprint
            ? { "If-None-Match": etagFromContentFingerprint(cached.fingerprint) }
            : undefined,
        });

        if (cancelled) return;

        if (response.status === 304) {
          if (cached) {
            writeTopStoriesCache(cached.stories, cached.total);
            if (typeof cached.total === "number") setFeedTotal(cached.total);
          }
          return;
        }

        if (!response.ok) return;

        const payload = (await response.json()) as { stories?: Story[]; total?: number };
        if (cancelled || !payload.stories?.length) return;

        const merged = cached ? mergeStoryLists(cached.stories, payload.stories) : payload.stories;
        writeTopStoriesCache(merged, payload.total);
        if (typeof payload.total === "number") setFeedTotal(payload.total);
        setStories((prev) => {
          if (prev.length === merged.length && prev.every((s, i) => s.slug === merged[i]?.slug)) {
            const same = prev.every((s, i) => {
              const next = merged[i];
              return next && s.updatedAt === next.updatedAt && s.articles.length === next.articles.length;
            });
            if (same) return prev;
          }
          return merged;
        });
      } catch {
        /* keep demo / cached feed */
      } finally {
        if (!cancelled) setRefreshing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch("/api/me/pro");
        if (!response.ok || cancelled) return;
        const payload = (await response.json()) as { isPro?: boolean };
        if (cancelled) return;
        setIsPro(Boolean(payload.isPro));
      } catch {
        /* treat as non-Pro */
      } finally {
        if (!cancelled) setProKnown(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const pinnedStories = useMemo(() => withPinnedPreviews(stories), [stories]);

  const visibleTopicIds = useMemo(() => visibleTopicIdsForStories(pinnedStories), [pinnedStories]);

  const filteredStories = useMemo(
    () => pinnedStories.filter((story) => storyMatchesTopic(story, activeTopicId)),
    [pinnedStories, activeTopicId],
  );

  const followedSet = useMemo(() => new Set(followedSlugs), [followedSlugs]);

  const canLoadMore =
    !refreshing &&
    (feedTotal === null ? stories.length >= HOME_TOP_STORIES_LIMIT : stories.length < feedTotal);

  const loadMore = useCallback(async () => {
    if (loadingMore || refreshing) return;
    setLoadingMore(true);
    setLoadMoreError(false);
    try {
      const response = await fetch(
        `/api/feed/top?limit=${HOME_TOP_STORIES_LIMIT}&offset=${stories.length}`,
      );
      if (!response.ok) {
        setLoadMoreError(true);
        return;
      }
      const payload = (await response.json()) as { stories?: Story[]; total?: number; fromApi?: boolean };
      if (payload.fromApi === false) {
        setLoadMoreError(true);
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
      setLoadMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, refreshing, stories]);

  const handleToggleFollow = useCallback(
    (slug: string) => {
      const story = stories.find((item) => item.slug === slug);
      setFollowedSlugs(toggleStoryFollowed(slug, story?.titleBn));
    },
    [stories],
  );

  const topicFilterProps = {
    activeTopicId,
    visibleTopicIds,
    onSelect: setActiveTopicId,
  };

  return (
    <>
    <section className="lg:grid lg:grid-cols-[minmax(0,1fr)_11.5rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-10">
      <div className="min-w-0 space-y-10">
        <div className="lg:hidden">
          <HomeTopicFilter {...topicFilterProps} layout="horizontal" />
        </div>

        <div>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <HomeStoriesSectionTitle />
            <HomeArchiveLink />
          </div>
          <div className="mb-4 space-y-2 rounded-lg border border-amber-300/70 bg-amber-50 px-3 py-2.5 text-sm text-amber-950 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-50">
            <p>
              <span className="font-bengali font-medium">ডেমো — সরিয়ে নেওয়া খবরের ভল্ট</span>
              <span className="text-amber-900/80 dark:text-amber-100/75"> · Taken-down vault: </span>
              <Link
                href={`/story/${TAKEN_DOWN_PREVIEW_SLUG}`}
                className="font-medium text-amber-900 underline decoration-amber-600/60 underline-offset-2 hover:text-amber-950 dark:text-amber-100"
              >
                open sample story
              </Link>
            </p>
            <p>
              <span className="font-bengali font-medium">ডেমো — শিরোনামের নিচের বাক্য</span>
              <span className="text-amber-900/80 dark:text-amber-100/75"> · Walk-back line: </span>
              <Link
                href={`/story/${WALKBACK_PREVIEW_SLUG}`}
                className="font-medium text-amber-900 underline decoration-amber-600/60 underline-offset-2 hover:text-amber-950 dark:text-amber-100"
              >
                open sample story
              </Link>
            </p>
            <p>
              <span className="font-bengali font-medium">ডেমো — প্রথম শিরোনাম</span>
              <span className="text-amber-900/80 dark:text-amber-100/75">
                {" "}
                · First headline (গ্রেপ্তার → গুঞ্জন, ৪০ মিনিট, সংশোধনী নেই):{" "}
              </span>
              <Link
                href={`/story/${FIRST_HEADLINE_PREVIEW_SLUG}`}
                className="font-medium text-amber-900 underline decoration-amber-600/60 underline-offset-2 hover:text-amber-950 dark:text-amber-100"
              >
                open sample story
              </Link>
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {filteredStories.map((story) => (
              <div key={story.slug} className="min-w-0">
                {story.slug === TAKEN_DOWN_PREVIEW_SLUG ? (
                  <p className="mb-2 text-xs font-medium text-amber-800 dark:text-amber-200">
                    <span className="font-bengali">নমুনা · ভল্ট</span>
                    <span className="text-amber-900/70 dark:text-amber-100/60"> · Vault demo card</span>
                  </p>
                ) : story.slug === WALKBACK_PREVIEW_SLUG ? (
                  <p className="mb-2 text-xs font-medium text-amber-800 dark:text-amber-200">
                    <span className="font-bengali">নমুনা · ওয়াকব্যাক</span>
                    <span className="text-amber-900/70 dark:text-amber-100/60"> · Walk-back demo card</span>
                  </p>
                ) : story.slug === FIRST_HEADLINE_PREVIEW_SLUG ? (
                  <p className="mb-2 text-xs font-medium text-rose-800 dark:text-rose-200">
                    <span className="font-bengali">নমুনা · প্রথম শিরোনাম</span>
                    <span className="text-rose-900/70 dark:text-rose-100/60"> · First headline demo card</span>
                  </p>
                ) : null}
                <StoryFeedCard
                  variant="home"
                  story={story}
                  isPro={isPro}
                  proKnown={proKnown}
                  followed={followedSet.has(story.slug)}
                  onToggleFollow={handleToggleFollow}
                  onFollowLocked={() => setPaywallOpen(true)}
                />
              </div>
            ))}
          </div>
          {filteredStories.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-500">
              No stories in this topic yet.{" "}
              <span className="font-bengali">এই টপিকে এখনো কোনো খবর নেই।</span>
            </p>
          ) : null}
          {canLoadMore ? <LoadMoreButton pending={loadingMore} onClick={() => void loadMore()} /> : null}
          {loadMoreError ? (
            <p className="mt-2 text-center text-sm text-zinc-500">Couldn&apos;t load more stories.</p>
          ) : null}
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-[4.5rem]">
          <HomeTopicFilter {...topicFilterProps} layout="sidebar" />
        </div>
      </aside>
    </section>

    <PaywallModal
      open={paywallOpen}
      onClose={() => setPaywallOpen(false)}
      featureId="follow_story"
    />
    </>
  );
}
