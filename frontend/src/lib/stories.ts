import { unstable_cache } from "next/cache";

import {
  fetchArticlesFeed,
  fetchBiasOverviewFeed,
  fetchRumors,
  sanitizeArticle,
  tryApiGet,
  tryFetchClusterBySlug,
  type Article,
  type Cluster,
  type ClusterDetail,
  type SourceBias,
} from "@/lib/api";
import { resolveArticleImageUrl, STORY_IMAGE_PLACEHOLDER } from "@/lib/article-image-url";
import { applyBlindspotDetection } from "@/lib/blindspot";
import { BD_SOURCES, DEMO_RUMOR_ARTICLES, DEMO_STORIES, getStoryBySlug, type Story } from "@/lib/demo-data";
import {
  hasBengaliScript,
  normalizeMixedScriptHeadline,
  pickPrimaryBengaliHeadline,
} from "@/lib/mixed-script-text";
import { safeHttpUrl, safeImageSrc } from "@/lib/safe-url";
import { applySourceDerivedSummaries } from "@/lib/source-digest";
import { FEED_PAGE_SIZE } from "@/lib/subscription-features";

/** Cluster and article pages are heavier than a shell listing, so wait longer than the 750ms shell timeout. */
const FEED_PAGE_TIMEOUT_MS = 8_000;

export type StoryPage = {
  stories: Story[];
  total: number;
  fromApi: boolean;
};

function deriveTitleBn(clusterTitle: string, articles: Story["articles"]): string {
  const title = clusterTitle.trim();
  if (hasBengaliScript(title)) return normalizeMixedScriptHeadline(title);
  const fromArticles = pickPrimaryBengaliHeadline(articles.map((a) => a.headline));
  if (fromArticles) return fromArticles;
  return title;
}

function sanitizeStoryArticle(article: Story["articles"][number]): Story["articles"][number] {
  const social = article.socialPreview;
  return {
    ...article,
    url: safeHttpUrl(article.url) ?? "",
    imageUrl: article.imageUrl ? safeImageSrc(article.imageUrl, STORY_IMAGE_PLACEHOLDER) : article.imageUrl,
    ownerUrl: safeHttpUrl(article.ownerUrl) ?? undefined,
    parentUrl: safeHttpUrl(article.parentUrl) ?? undefined,
    socialPreview: social
      ? { ...social, imageUrl: safeHttpUrl(social.imageUrl) ?? undefined }
      : social,
  };
}

function finalizeStory(story: Story): Story {
  const normalized: Story = {
    ...story,
    titleBn: normalizeMixedScriptHeadline(story.titleBn),
    articles: story.articles.map(sanitizeStoryArticle),
  };
  return applyBlindspotDetection(applySourceDerivedSummaries(normalized));
}

function storyShellFromCluster(cluster: Cluster, articles: Story["articles"]): Story {
  const demo = getStoryBySlug(cluster.slug);
  if (demo) return finalizeStory(demo);
  return finalizeStory({
    slug: cluster.slug,
    title: cluster.title,
    titleBn: deriveTitleBn(cluster.title, articles),
    summary: "",
    summaryBn: "",
    category: cluster.category ?? "News",
    categoryBn: cluster.category_bn ?? "সংবাদ",
    isBlindspot: false,
    perspectiveSummaries: {},
    articles,
    updatedAt: cluster.last_article_at ?? cluster.updated_at ?? cluster.created_at,
  });
}

function mapClusterArticles(cluster: Cluster | ClusterDetail): Story["articles"] {
  const rows = cluster.articles ?? [];
  if (rows.length === 0) return [];
  return rows.map((article) => ({
    sourceId: String(article.source_id),
    headline: article.title,
    url: article.url,
    excerpt: article.excerpt ?? "",
    imageUrl: resolveArticleImageUrl(
      article.image_url ?? article.social_preview_image_url,
    ),
    publishedAt: article.published_at ?? cluster.created_at,
    sourceName: article.source_name ?? undefined,
    biasScore: article.bias_score ?? undefined,
    ownerName: article.owner_name ?? undefined,
    ownerUrl: article.owner_url ?? undefined,
    parentName: article.parent_name ?? undefined,
    parentUrl: article.parent_url ?? undefined,
    isRumor: article.is_rumor || undefined,
    perspective: article.perspective ?? undefined,
    removedAt: article.removed_at ?? undefined,
    originalHeadline: article.original_title ?? undefined,
    originalSeenAt: article.original_seen_at ?? undefined,
    headlineEditedAt: article.headline_edited_at ?? undefined,
    correctionNoted: article.correction_noted || undefined,
    socialPreview:
      article.social_preview_title || article.social_preview_description || article.social_preview_image_url
        ? {
            title: article.social_preview_title ?? undefined,
            description: article.social_preview_description ?? undefined,
            imageUrl: article.social_preview_image_url ?? undefined,
          }
        : undefined,
  }));
}

function mapApiArticles(cluster: ClusterDetail): Story["articles"] {
  return mapClusterArticles(cluster);
}

export function storyFromCluster(cluster: Cluster): Story {
  return storyShellFromCluster(cluster, mapClusterArticles(cluster));
}

export function storyFromClusterDetail(cluster: ClusterDetail): Story {
  const demo = getStoryBySlug(cluster.slug);
  if (demo) return finalizeStory(demo);
  return storyShellFromCluster(cluster, mapApiArticles(cluster));
}

export function demoStoryFromCluster(cluster: Cluster): Story | undefined {
  return getStoryBySlug(cluster.slug);
}

async function loadTopStoriesUncached(limit: number, offset: number): Promise<StoryPage> {
  const data = await tryApiGet<{ items: Cluster[]; total: number }>(
    `/clusters?limit=${limit}&offset=${offset}`,
    FEED_PAGE_TIMEOUT_MS,
  );
  if (data && (data.items.length > 0 || offset > 0)) {
    return {
      stories: data.items.map((c) => storyFromCluster(c)),
      total: data.total ?? 0,
      fromApi: true,
    };
  }
  const demo = DEMO_STORIES.map(finalizeStory);
  return {
    stories: demo.slice(offset, offset + limit),
    total: demo.length,
    fromApi: false,
  };
}

const getTopStoriesCached = unstable_cache(
  async (limit: number, offset: number) => loadTopStoriesUncached(limit, offset),
  ["top-stories"],
  { revalidate: 60 },
);

export async function getTopStories(limit = FEED_PAGE_SIZE, offset = 0): Promise<StoryPage> {
  return getTopStoriesCached(limit, offset);
}

/** Route handlers and other non-RSC callers (avoids `unstable_cache` request context). */
export async function resolveStoryBySlugDirect(
  slug: string,
): Promise<{ story: Story; fromApi: boolean } | null> {
  const demo = getStoryBySlug(slug);
  if (demo) return { story: finalizeStory(demo), fromApi: false };

  const cluster = await tryFetchClusterBySlug(slug);
  if (cluster) return { story: storyFromClusterDetail(cluster), fromApi: true };

  return null;
}

const resolveStoryBySlugCached = unstable_cache(
  async (slug: string) => resolveStoryBySlugDirect(slug),
  ["resolve-story-by-slug"],
  { revalidate: 60 },
);

export async function resolveStoryBySlug(
  slug: string,
): Promise<{ story: Story; fromApi: boolean } | null> {
  return resolveStoryBySlugCached(slug);
}

export async function getRumorsFeed(limit = 30): Promise<{ items: Article[]; fromApi: boolean }> {
  try {
    const data = await fetchRumors(limit);
    if (data.items.length > 0) return { items: data.items, fromApi: true };
  } catch {
    /* demo fallback */
  }
  return { items: DEMO_RUMOR_ARTICLES.slice(0, limit).map(sanitizeArticle), fromApi: false };
}

export async function getBrowseClusters(limit = FEED_PAGE_SIZE, offset = 0): Promise<StoryPage> {
  return getTopStories(limit, offset);
}

export type BiasSourceView = {
  id: string;
  name: string;
  nameBn: string;
  biasScore: number | null;
};

export async function getBiasSources(): Promise<{ sources: BiasSourceView[]; fromApi: boolean }> {
  const { sources, fromApi } = await fetchBiasOverviewFeed();
  if (fromApi && sources.length > 0) {
    return {
      fromApi: true,
      sources: sources.map((s: SourceBias) => ({
        id: String(s.source_id),
        name: s.name,
        nameBn: s.name,
        biasScore: s.bias_score,
      })),
    };
  }
  return {
    fromApi: false,
    sources: BD_SOURCES.map((s) => ({
      id: s.id,
      name: s.name,
      nameBn: s.nameBn,
      biasScore: s.biasScore,
    })),
  };
}

export async function getLatestArticlesFeed(
  limit = FEED_PAGE_SIZE,
  offset = 0,
): Promise<{ items: Article[]; total: number; fromApi: boolean }> {
  return fetchArticlesFeed(limit, undefined, offset, FEED_PAGE_TIMEOUT_MS);
}

export async function getBlindspotStories(
  limit = 12,
): Promise<{ stories: Story[]; fromApi: boolean }> {
  const data = await tryApiGet<{ items: Cluster[]; total: number }>(
    `/clusters?limit=40`,
    FEED_PAGE_TIMEOUT_MS,
  );
  if (data && data.items.length > 0) {
    const blindspots = data.items
      .map((cluster) => storyFromCluster(cluster))
      .filter((story) => story.isBlindspot)
      .slice(0, limit);
    if (blindspots.length > 0) {
      return { stories: blindspots, fromApi: true };
    }
  }

  const demo = DEMO_STORIES.map(finalizeStory).filter((story) => story.isBlindspot);
  return { stories: demo.slice(0, limit), fromApi: false };
}
