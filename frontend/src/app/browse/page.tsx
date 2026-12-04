import Link from "next/link";

import { ApiDegradedBanner } from "@/components/ApiDegradedBanner";
import { BrowseArticlesSection } from "@/components/BrowseArticlesSection";
import { BrowseClustersSection } from "@/components/BrowseClustersSection";
import { DEMO_STORIES } from "@/lib/demo-data";
import { FEED_PAGE_SIZE } from "@/lib/subscription-features";
import { getBrowseClusters, getLatestArticlesFeed } from "@/lib/stories";

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{ cluster?: string }>;
}) {
  const { cluster: clusterSlug } = await searchParams;

  const [articlesFeed, clustersFeed] = await Promise.all([
    getLatestArticlesFeed(FEED_PAGE_SIZE),
    getBrowseClusters(FEED_PAGE_SIZE),
  ]);

  const { stories, total: clusterTotal, fromApi: clustersFromApi } = clustersFeed;
  const { items: articleItems, total: articleTotal, fromApi: articlesFromApi } = articlesFeed;
  const demoBySlug = new Map(DEMO_STORIES.map((s) => [s.slug, s]));
  const activeStory = clusterSlug ? stories.find((s) => s.slug === clusterSlug) ?? demoBySlug.get(clusterSlug) : undefined;

  return (
    <div className="space-y-8 pb-4">
      <header>
        <h1 className="page-title">Browse</h1>
        <p className="mt-2 text-zinc-400">Story clusters and latest ingested articles.</p>
        {!clustersFromApi || !articlesFromApi ? (
          <div className="mt-4">
            <ApiDegradedBanner compact />
          </div>
        ) : null}
      </header>

      {activeStory ? (
        <section className="rounded-xl border border-zinc-800 bg-ink-900/50 p-5">
          <p className="text-xs uppercase tracking-widest text-zinc-500">Selected story</p>
          <h2 lang="bn" className="story-title-bn mt-1 text-xl font-semibold leading-snug">
            {activeStory.titleBn}
          </h2>
          <Link href={`/story/${activeStory.slug}`} className="mt-3 inline-block text-sm text-accent">
            Open full coverage →
          </Link>
        </section>
      ) : null}

      <BrowseClustersSection initialStories={stories} total={clusterTotal} />

      <BrowseArticlesSection initialArticles={articleItems} total={articleTotal} />
    </div>
  );
}
