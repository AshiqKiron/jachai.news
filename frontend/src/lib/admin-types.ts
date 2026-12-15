export type AdminClusterPreview = {
  id: number;
  slug: string;
  title: string;
  created_at: string;
  article_count: number;
};

export type AdminOverview = {
  articles_total: number;
  clusters_total: number;
  sources_total: number;
  rumors_total: number;
  latest_article_at: string | null;
  latest_cluster_at: string | null;
  sources: AdminSourceStat[];
  recent_clusters: AdminClusterPreview[];
  ai_provider: string;
  ingest_key_configured: boolean;
  groq_configured: boolean;
  gemini_configured: boolean;
  ingest_schedule: AdminIngestSchedule;
  recent_ingest_runs?: AdminIngestRun[];
};

export type AdminIngestSchedule = {
  interval_minutes: number;
  allowed_intervals_minutes: number[];
  scheduler_enabled: boolean;
  last_scheduled_at: string | null;
};

export type SourceIngestMode = "rss" | "file";

export type AdminSourceStat = {
  source_id: number;
  name: string;
  feed_url: string;
  article_count: number;
  bias_score: number | null;
  disabled: boolean;
  ingest_mode: SourceIngestMode;
};

export type AdminIngestRunStatus = "success" | "partial" | "failed";
export type AdminIngestRunTrigger = "automatic" | "manual" | "cli";

export type AdminIngestRun = {
  id: number;
  started_at: string;
  finished_at: string;
  status: AdminIngestRunStatus;
  trigger: AdminIngestRunTrigger;
  sources_processed: number;
  sources_failed: number;
  articles_fetched: number;
  articles_created: number;
  articles_skipped_duplicate?: number;
  clusters_created?: number;
  feeds_not_modified: number;
  error?: string | null;
};

export type IngestSourceOutcome = {
  source_id: number;
  name: string;
  status: "success" | "failed" | "skipped";
  articles_created: number;
  error?: string | null;
};

export type IngestResponse = {
  sources_processed: number;
  articles_fetched: number;
  articles_created: number;
  articles_skipped_duplicate: number;
  titles_revised?: number;
  clusters_created: number;
  clusters_updated: number;
  errors: string[];
  source_outcomes?: IngestSourceOutcome[];
};

export type IngestAccepted = {
  job_id: string;
  status: string;
};

export type IngestJobStatus = {
  job_id: string;
  status: string;
  result: IngestResponse | null;
  error: string | null;
  progress_current?: number | null;
  progress_total?: number | null;
  source_outcomes?: IngestSourceOutcome[];
};
