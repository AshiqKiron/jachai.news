import { resolveApiBase } from "@/lib/api-base";
import { API_FETCH_TIMEOUT_MS, API_LISTING_TIMEOUT_MS, fetchJsonSafe } from "@/lib/api-resilience";
import { encodeRouteSlug } from "@/lib/route-slug";
import { safeHttpUrl, safeImageHttpUrl } from "@/lib/safe-url";

function apiBase(): string {
  return resolveApiBase();
}

export { API_FETCH_TIMEOUT_MS };

export type Article = {
  id: number;
  source_id: number;
  cluster_id: number | null;
  title: string;
  url: string;
  excerpt: string | null;
  image_url?: string | null;
  published_at: string | null;
  is_rumor: boolean;
  /** Present on cluster detail payloads when the API joins source metadata. */
  source_name?: string | null;
  bias_score?: number | null;
  owner_name?: string | null;
  owner_url?: string | null;
  parent_name?: string | null;
  parent_url?: string | null;
  original_title?: string | null;
  original_seen_at?: string | null;
  headline_edited_at?: string | null;
  correction_noted?: boolean;
  social_preview_title?: string | null;
  social_preview_description?: string | null;
  social_preview_image_url?: string | null;
  author?: string | null;
  section?: string | null;
  perspective?: PerspectiveApi | null;
  rumor_flag_reason?: string | null;
  rumor_marked_at?: string | null;
  first_seen_at?: string | null;
  updated_at?: string | null;
  last_ingested_at?: string | null;
  availability_status?: string | null;
  last_availability_check?: string | null;
  removed_at?: string | null;
  removed_headline?: string | null;
  removed_excerpt?: string | null;
  archive_snapshot_url?: string | null;
};

export type PerspectiveApi = "neutral" | "establishment" | "opposition" | "international";

export type Cluster = {
  id: number;
  slug: string;
  title: string;
  summary: string | null;
  topic_id?: string;
  category?: string | null;
  category_bn?: string | null;
  created_at: string;
  updated_at?: string | null;
  last_article_at?: string | null;
  articles?: Article[];
};

export type ClusterDetail = Cluster & {
  articles: Article[];
};

export type SourceBias = {
  source_id: number;
  name: string;
  bias_score: number | null;
};

export type NewsSourceRef = {
  source_id: number;
  name: string;
};

function optionalPublicUrl(value: string | null | undefined): string | null | undefined {
  if (value == null) return value;
  return safeHttpUrl(value);
}

export function sanitizeArticle(article: Article): Article {
  return {
    ...article,
    url: safeHttpUrl(article.url) ?? "",
    image_url: article.image_url == null ? article.image_url : safeImageHttpUrl(article.image_url),
    owner_url: optionalPublicUrl(article.owner_url),
    parent_url: optionalPublicUrl(article.parent_url),
    social_preview_image_url:
      article.social_preview_image_url == null
        ? article.social_preview_image_url
        : safeImageHttpUrl(article.social_preview_image_url),
    archive_snapshot_url: optionalPublicUrl(article.archive_snapshot_url),
  };
}

function sanitizeCluster(cluster: Cluster): Cluster {
  if (!cluster.articles?.length) return cluster;
  return { ...cluster, articles: cluster.articles.map(sanitizeArticle) };
}

async function apiGet<T>(path: string): Promise<T> {
  const result = await fetchJsonSafe<T>(`${apiBase()}${path}`, { next: { revalidate: 60 } });
  if (!result.ok) {
    throw new Error(`API ${path} failed: ${result.status ?? "network"}`);
  }
  return result.data;
}

export async function tryApiGet<T>(path: string, timeoutMs = API_LISTING_TIMEOUT_MS): Promise<T | null> {
  const result = await fetchJsonSafe<T>(`${apiBase()}${path}`, {
    next: { revalidate: 60 },
    timeoutMs,
  });
  return result.ok ? result.data : null;
}

export function fetchArticles(limit = 12, sourceId?: number) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (sourceId !== undefined) params.set("source_id", String(sourceId));
  return apiGet<{ items: Article[]; total: number }>(`/articles?${params.toString()}`).then((data) => ({
    ...data,
    items: (data.items ?? []).map(sanitizeArticle),
  }));
}

export function fetchClusters(limit = 12, offset = 0) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return apiGet<{ items: Cluster[]; total: number }>(`/clusters?${params.toString()}`).then((data) => ({
    ...data,
    items: (data.items ?? []).map(sanitizeCluster),
  }));
}

export function fetchRumors(limit = 12) {
  return apiGet<{ items: Article[]; total: number }>(`/rumors?limit=${limit}`).then((data) => ({
    ...data,
    items: (data.items ?? []).map(sanitizeArticle),
  }));
}

export function fetchBiasOverview() {
  return apiGet<{ sources: SourceBias[] }>("/bias");
}

export async function tryFetchClusterBySlug(slug: string): Promise<ClusterDetail | null> {
  const detail = await tryApiGet<ClusterDetail>(
    `/clusters/${encodeRouteSlug(slug)}`,
    API_FETCH_TIMEOUT_MS,
  );
  return detail ? (sanitizeCluster(detail) as ClusterDetail) : null;
}

export async function fetchArticlesFeed(
  limit = 12,
  sourceId?: number,
  offset = 0,
  timeoutMs = API_LISTING_TIMEOUT_MS,
): Promise<{ items: Article[]; total: number; fromApi: boolean }> {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (sourceId !== undefined) params.set("source_id", String(sourceId));
  const data = await tryApiGet<{ items: Article[]; total: number }>(
    `/articles?${params.toString()}`,
    timeoutMs,
  );
  if (!data) return { items: [], total: 0, fromApi: false };
  return {
    items: (data.items ?? []).map(sanitizeArticle),
    total: data.total ?? 0,
    fromApi: true,
  };
}

export async function fetchCustomSourcesFeed(): Promise<{ items: NewsSourceRef[]; fromApi: boolean }> {
  const data = await tryApiGet<{ items: NewsSourceRef[] }>("/sources?custom_only=true");
  if (!data) return { items: [], fromApi: false };
  return { items: data.items ?? [], fromApi: true };
}

export async function fetchBiasOverviewFeed(): Promise<{ sources: SourceBias[]; fromApi: boolean }> {
  const data = await tryApiGet<{ sources: SourceBias[] }>("/bias");
  if (!data) return { sources: [], fromApi: false };
  return { sources: data.sources ?? [], fromApi: true };
}
