"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ArticleImage } from "@/components/ArticleImage";
import { CoverageBar } from "@/components/CoverageBar";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { OutboundLink } from "@/components/OutboundLink";
import type { Article } from "@/lib/api";
import { resolveArticleImageUrl } from "@/lib/article-image-url";
import type { Story } from "@/lib/demo-data";
import { storyForFeedArticle } from "@/lib/feed-article-story";
import { encodeRouteSlug } from "@/lib/route-slug";
import { FEED_PAGE_SIZE } from "@/lib/subscription-features";

type Props = {
  initialArticles: Article[];
  total: number;
};

function coverageStoryForArticle(
  article: Article,
  clusterStories: Record<string, Story>,
): Story {
  const slug = article.cluster_slug?.trim();
  if (slug) {
    const clusterStory = clusterStories[slug];
    if (clusterStory && clusterStory.articles.length > 0) {
      return clusterStory;
    }
  }
  return storyForFeedArticle(article);
}

export function BrowseArticlesSection({ initialArticles, total }: Props) {
  const [articles, setArticles] = useState(initialArticles);
  const [feedTotal, setFeedTotal] = useState(total);
  const [clusterStories, setClusterStories] = useState<Record<string, Story>>({});
  const clusterStoriesLoaded = useRef<Set<string>>(new Set());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const clusterSlugs = useMemo(() => {
    const slugs = new Set<string>();
    for (const article of articles) {
      const slug = article.cluster_slug?.trim();
      if (slug) slugs.add(slug);
    }
    return [...slugs];
  }, [articles]);

  useEffect(() => {
    const missing = clusterSlugs.filter((slug) => !clusterStoriesLoaded.current.has(slug));
    if (missing.length === 0) return;

    let cancelled = false;
    void Promise.all(
      missing.map(async (slug) => {
        clusterStoriesLoaded.current.add(slug);
        try {
          const response = await fetch(`/api/story/${encodeRouteSlug(slug)}`);
          if (!response.ok || cancelled) return;
          const payload = (await response.json()) as { story?: Story };
          if (!payload.story?.articles?.length || cancelled) return;
          setClusterStories((current) =>
            current[slug] ? current : { ...current, [slug]: payload.story! },
          );
        } catch {
          /* keep single-article fallback bar */
        }
      }),
    );

    return () => {
      cancelled = true;
    };
  }, [clusterSlugs]);

  if (articles.length === 0) return null;

  const canLoadMore = articles.length < feedTotal;

  async function loadMore() {
    if (pending || articles.length >= feedTotal) return;
    setPending(true);
    setError(false);
    try {
      const response = await fetch(
        `/api/feed/articles?limit=${FEED_PAGE_SIZE}&offset=${articles.length}`,
      );
      if (!response.ok) {
        setError(true);
        return;
      }
      const payload = (await response.json()) as {
        items?: Article[];
        total?: number;
        fromApi?: boolean;
      };
      if (payload.fromApi === false) {
        setError(true);
        return;
      }
      const incoming = payload.items ?? [];
      const seen = new Set(articles.map((article) => article.id));
      const extra = incoming.filter((article) => !seen.has(article.id));
      if (incoming.length === 0 || extra.length === 0) {
        setFeedTotal(articles.length);
        return;
      }
      setArticles((current) => [...current, ...extra]);
      if (typeof payload.total === "number") setFeedTotal(payload.total);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <h2 className="mb-3 text-sm font-medium uppercase tracking-widest text-zinc-500">Latest articles (API)</h2>
      <ul className="card-grid">
        {articles.map((article) => (
          <li key={article.id} className="rounded-xl border border-zinc-800 bg-ink-900/40 px-4 py-3">
            <div className="flex gap-3">
              <OutboundLink href={article.url} className="shrink-0 overflow-hidden rounded-lg">
                <ArticleImage
                  src={resolveArticleImageUrl(article.image_url)}
                  alt=""
                  className="h-16 w-24 object-cover"
                />
              </OutboundLink>
              <div className="min-w-0 flex-1">
                <OutboundLink href={article.url} className="font-medium text-zinc-100">
                  {article.title}
                </OutboundLink>
                {article.excerpt ? (
                  <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{article.excerpt}</p>
                ) : null}
              </div>
            </div>
            <div className="relative z-10 mt-3 overflow-visible">
              <CoverageBar
                story={coverageStoryForArticle(article, clusterStories)}
                compact
              />
            </div>
          </li>
        ))}
      </ul>
      {canLoadMore ? <LoadMoreButton pending={pending} onClick={() => void loadMore()} /> : null}
      {error ? (
        <p className="mt-2 text-center text-sm text-zinc-500">Couldn&apos;t load more articles.</p>
      ) : null}
    </section>
  );
}