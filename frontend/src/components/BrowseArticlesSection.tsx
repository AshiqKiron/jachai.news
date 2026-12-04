"use client";

import { useState } from "react";

import { ArticleImage } from "@/components/ArticleImage";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import type { Article } from "@/lib/api";
import { resolveArticleImageUrl } from "@/lib/article-image-url";
import { FEED_PAGE_SIZE } from "@/lib/subscription-features";

type Props = {
  initialArticles: Article[];
  total: number;
};

export function BrowseArticlesSection({ initialArticles, total }: Props) {
  const [articles, setArticles] = useState(initialArticles);
  const [feedTotal, setFeedTotal] = useState(total);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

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
      <ul className="divide-y divide-zinc-800 rounded-xl border border-zinc-800">
        {articles.map((article) => (
          <li key={article.id} className="px-4 py-3">
            <div className="flex gap-3">
              <a
                href={article.url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 overflow-hidden rounded-lg"
              >
                <ArticleImage
                  src={resolveArticleImageUrl(article.image_url)}
                  alt=""
                  className="h-16 w-24 object-cover"
                />
              </a>
              <div className="min-w-0 flex-1">
                <a href={article.url} target="_blank" rel="noreferrer" className="font-medium text-zinc-100">
                  {article.title}
                </a>
                {article.excerpt ? (
                  <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{article.excerpt}</p>
                ) : null}
              </div>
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
