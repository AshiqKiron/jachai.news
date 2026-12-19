"use client";

import dynamic from "next/dynamic";
import { notFound } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";

import { ApiDegradedBanner } from "@/components/ApiDegradedBanner";
import { ArticleImage } from "@/components/ArticleImage";
import { ClientErrorBoundary } from "@/components/ClientErrorBoundary";
import { BlindspotBanner } from "@/components/BlindspotBanner";
import { AntiClickbaitSummaryPanel } from "@/components/AntiClickbaitSummaryPanel";
import { PartialityBanner } from "@/components/PartialityBanner";
import { SharedOwnershipReveal } from "@/components/SharedOwnershipReveal";
import { UnnamedSourceReveal } from "@/components/UnnamedSourceReveal";
import { TakenDownVault } from "@/components/TakenDownVault";
import { WalkbackPin } from "@/components/WalkbackPin";
import { FirstHeadlineCards } from "@/components/FirstHeadlineCard";
import { StoryDetailMetaBar } from "@/components/StoryDetailMetaBar";
import { StoryDetailSidebar } from "@/components/StoryDetailSidebar";
import { STORY_IMAGE_PLACEHOLDER, resolveStoryLeadImageUrl } from "@/lib/article-image-url";
import { applyBlindspotDetection, type BlindspotAxisPerspective } from "@/lib/blindspot";
import { analyzePartiality } from "@/lib/partiality";
import { type Story } from "@/lib/demo-data";
import {
  readStoryCache,
  storyFingerprint,
  writeStoryCache,
} from "@/lib/client-story-cache";
import { hydrateClientStory } from "@/lib/client-story-hydrate";
import { hasBengaliScript, storySubtitle } from "@/lib/mixed-script-text";
import { enrichArticles } from "@/lib/coverage";
import { isStoryFollowed, toggleStoryFollowed } from "@/lib/followed-stories";
import { clusterBiasScore } from "@/lib/partiality";
import { readingTopicIdForStory, recordStoryRead } from "@/lib/reading-history";
import { pickSharpestRevealKind } from "@/lib/story-share-card";
import { buildStoryShareDescription, buildStoryShareTitle } from "@/lib/story-share";
import { walkbackForStory } from "@/lib/walkback-line";
import { etagFromContentFingerprint } from "@/lib/feed-etag";
import { decodeRouteSlug, encodeRouteSlug } from "@/lib/route-slug";
import { WalkbackShareTeaser } from "@/components/WalkbackShareTeaser";
import { coverageSpectrumModeForStory } from "@/lib/story-topics";
import { useProAccess } from "@/lib/use-pro-access";

const StoryTabs = dynamic(
  () => import("@/components/StoryTabs").then((mod) => mod.StoryTabs),
  {
    loading: () => <div className="mt-6 h-64 animate-pulse rounded-xl bg-zinc-800/30" />,
  },
);

type ResolvedStory = { story: Story; fromApi: boolean };

type Props = {
  slug: string;
  /** Demo/SSR seed so the page is readable before client fetch + when API is offline. */
  initialStory?: Story | null;
};

export function StoryDetailPanel({ slug: slugParam, initialStory = null }: Props) {
  const slug = decodeRouteSlug(slugParam);
  const [resolved, setResolved] = useState<ResolvedStory | null>(null);
  const [notFoundState, setNotFoundState] = useState(false);
  const { isPro, proKnown } = useProAccess();
  const [followed, setFollowed] = useState(false);

  useLayoutEffect(() => {
    const cached = readStoryCache(slug);
    if (cached) {
      setResolved({ story: cached, fromApi: true });
    } else if (initialStory) {
      setResolved({ story: hydrateClientStory(initialStory), fromApi: false });
    } else {
      setResolved(null);
    }
    setNotFoundState(false);
    setFollowed(isStoryFollowed(slug));
  }, [slug, initialStory]);

  const handleToggleFollow = useCallback(
    (storySlug: string) => {
      const titleBn = resolved?.story.titleBn;
      toggleStoryFollowed(storySlug, titleBn);
      setFollowed(isStoryFollowed(storySlug));
    },
    [resolved?.story.titleBn],
  );

  useEffect(() => {
    const cached = readStoryCache(slug);

    let cancelled = false;

    void (async () => {
      try {
        const etag = cached ? etagFromContentFingerprint(storyFingerprint(cached)) : null;
        const response = await fetch(`/api/story/${encodeRouteSlug(slug)}`, {
          headers: etag ? { "If-None-Match": etag } : undefined,
        });

        if (cancelled) return;

        if (response.status === 404) {
          if (!cached) setNotFoundState(true);
          return;
        }

        if (response.status === 304) {
          if (cached) writeStoryCache(cached);
          return;
        }

        if (!response.ok) return;

        const payload = (await response.json()) as ResolvedStory;
        if (cancelled || !payload.story) return;

        const story = hydrateClientStory(payload.story);
        writeStoryCache(story);
        setResolved((prev) => {
          const next = { ...payload, story };
          if (prev && storyFingerprint(prev.story) === storyFingerprint(story)) {
            return prev.story.titleBn === story.titleBn ? prev : next;
          }
          return next;
        });
      } catch {
        /* keep cached / skeleton */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (!resolved?.story) return;
    const hydrated = applyBlindspotDetection(resolved.story);
    recordStoryRead({
      slug,
      titleBn: hydrated.titleBn,
      biasScore: clusterBiasScore(hydrated),
      topicId: readingTopicIdForStory(hydrated),
      ...(hydrated.isBlindspot &&
      hydrated.blindspotPerspective &&
      (hydrated.blindspotPerspective === "establishment" ||
        hydrated.blindspotPerspective === "opposition")
        ? {
            isBlindspot: true,
            blindspotPerspective: hydrated.blindspotPerspective as BlindspotAxisPerspective,
          }
        : {}),
    });
  }, [slug, resolved]);

  if (notFoundState) {
    notFound();
  }

  if (!resolved) {
    return <StoryDetailSkeleton />;
  }

  const { fromApi } = resolved;
  const story = applyBlindspotDetection(resolved.story);
  const politicalSpectrum = coverageSpectrumModeForStory(story) === "government";
  const partiality = politicalSpectrum ? analyzePartiality(story) : null;
  const articles = enrichArticles(story);
  const revealKind = pickSharpestRevealKind(articles);
  const summaryBullets = story.summaryBullets ?? [];
  const subtitle = storySubtitle(story.title, story.titleBn);
  const walkback = walkbackForStory(story);
  const shareTitle = buildStoryShareTitle(story);
  const shareText = walkback?.sentence.trim() || buildStoryShareDescription(story);
  const showProDetail = proKnown && isPro;
  const leadImage = resolveStoryLeadImageUrl(story);
  const showLeadImage = leadImage !== STORY_IMAGE_PLACEHOLDER;
  const leadSourceName = showLeadImage
    ? story.articles.find((article) => {
        const urls = [article.imageUrl, article.socialPreview?.imageUrl].filter(Boolean) as string[];
        return urls.some((url) => url.trim() === leadImage);
      })?.sourceName
    : undefined;
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-10 xl:grid-cols-[minmax(0,1fr)_20rem] xl:gap-12">
      <div className="min-w-0 space-y-8">
      {fromApi && story.articles.length === 0 ? <ApiDegradedBanner compact /> : null}

      <header className="space-y-5">
        {showLeadImage ? (
          <figure>
            <ArticleImage
              src={leadImage}
              alt=""
              loading="eager"
              className="aspect-[16/9] w-full rounded-md object-cover"
            />
            {leadSourceName ? (
              <figcaption className="mt-1.5 text-xs text-zinc-500">{leadSourceName}</figcaption>
            ) : null}
          </figure>
        ) : null}
        <TakenDownVault articles={articles} showOriginal={showProDetail} />
        {walkback ? (
          <WalkbackPin sentence={walkback.sentence} sourceName={walkback.sourceName} />
        ) : null}
        {walkback ? (
          <WalkbackShareTeaser
            slug={slug}
            sentence={walkback.sentence}
            shareTitle={shareTitle}
            shareText={shareText}
          />
        ) : null}
        <h1 lang={hasBengaliScript(story.titleBn) ? "bn" : "en"} className="page-title-lg story-title-bn">
          {story.titleBn}
        </h1>
        {subtitle ? <p className="text-base leading-snug text-zinc-500">{subtitle}</p> : null}
        {summaryBullets.length > 0 ? (
          <AntiClickbaitSummaryPanel bullets={summaryBullets} />
        ) : story.summaryBn ? (
          <p className="text-sm leading-relaxed text-zinc-400">{story.summaryBn}</p>
        ) : null}
        <FirstHeadlineCards articles={story.articles} isPro={isPro} proKnown={proKnown} />
        <StoryDetailMetaBar
          story={story}
          slug={slug}
          shareTitle={shareTitle}
          shareText={shareText}
          titleBn={story.titleBn}
          isPro={isPro}
          proKnown={proKnown}
          followed={followed}
          onToggleFollow={handleToggleFollow}
        />
        {revealKind === "ownership" ? (
          <SharedOwnershipReveal articles={articles} isPro={isPro} proKnown={proKnown} />
        ) : null}
        {revealKind === "unnamed" ? (
          <UnnamedSourceReveal articles={articles} isPro={isPro} proKnown={proKnown} />
        ) : null}
        {partiality || (politicalSpectrum && story.isBlindspot) ? (
          <div className="space-y-2">
            {partiality ? (
              <PartialityBanner analysis={partiality} spectrumMode="government" comfortable />
            ) : null}
            {politicalSpectrum && story.isBlindspot &&
            story.blindspotPerspective &&
            (story.blindspotPerspective === "establishment" ||
              story.blindspotPerspective === "opposition") ? (
              <BlindspotBanner
                perspective={story.blindspotPerspective as BlindspotAxisPerspective}
                comfortable
              />
            ) : null}
          </div>
        ) : null}
      </header>

      <div className="lg:hidden">
        <StoryDetailSidebar story={story} />
      </div>

      <ClientErrorBoundary title="Story coverage could not load">
        <StoryTabs story={story} articles={articles} />
      </ClientErrorBoundary>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-28">
          <StoryDetailSidebar story={story} />
        </div>
      </aside>
    </div>
  );
}

function StoryDetailSkeleton() {
  return (
    <div className="animate-pulse lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
      <div className="space-y-8">
        <header className="space-y-4">
          <div className="aspect-[16/9] w-full rounded-md bg-zinc-800/70" />
          <div className="h-3 w-40 rounded bg-zinc-800" />
          <div className="h-10 w-full max-w-2xl rounded bg-zinc-800" />
          <div className="h-6 w-3/4 max-w-xl rounded bg-zinc-800/80" />
          <div className="h-16 w-full rounded bg-zinc-800/60" />
        </header>
        <div className="h-12 rounded-lg bg-zinc-800/40" />
        <div className="h-64 rounded-lg bg-zinc-800/30" />
      </div>
      <aside className="hidden space-y-4 lg:block">
        <div className="h-48 rounded-lg bg-zinc-800/40" />
        <div className="h-56 rounded-lg bg-zinc-800/35" />
      </aside>
    </div>
  );
}
