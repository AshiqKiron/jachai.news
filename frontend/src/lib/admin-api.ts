import "server-only";

import { unstable_cache } from "next/cache";

import { SERVER_API_BASE, serverApiOrigin } from "@/lib/api-base";
import {
  API_FETCH_TIMEOUT_MS,
  API_WRITE_TIMEOUT_MS,
  fetchJsonSafe,
} from "@/lib/api-resilience";
import {
  fetchAdminIngestJobStatus,
  startAdminIngest,
  type StartAdminIngestResult,
} from "@/lib/admin-ingest-server";
import type {
  AdminIngestRun,
  AdminIngestSchedule,
  AdminOverview,
  AdminSourceStat,
  IngestResponse,
} from "@/lib/admin-types";

export { fetchAdminIngestJobStatus, startAdminIngest, type StartAdminIngestResult };

const API_BASE = SERVER_API_BASE;
const ADMIN_OVERVIEW_REVALIDATE_SEC = 15;
/** Match public listing timeouts — 500ms falsely flagged a slow-but-healthy API. */
const ADMIN_HEALTH_TIMEOUT_MS = API_FETCH_TIMEOUT_MS;
/** Overview embeds every source row — allow slower DB reads than public listings. */
const ADMIN_OVERVIEW_TIMEOUT_MS = 20_000;
export const ADMIN_SOURCES_LIST_TIMEOUT_MS = 20_000;
/** Ingest history + schedule hit the same remote Postgres as overview. */
const ADMIN_INGEST_OPS_TIMEOUT_MS = ADMIN_OVERVIEW_TIMEOUT_MS;

function adminHeaders(): HeadersInit {
  const headers: HeadersInit = { Accept: "application/json" };
  const key = process.env.ADMIN_API_KEY;
  if (key) headers["X-Admin-Key"] = key;
  return headers;
}

export type { AdminOverview } from "@/lib/admin-types";

export async function fetchAdminOverview(): Promise<AdminOverview | null> {
  const result = await fetchJsonSafe<AdminOverview>(`${API_BASE}/admin/overview`, {
    headers: adminHeaders(),
    cache: "no-store",
    timeoutMs: ADMIN_OVERVIEW_TIMEOUT_MS,
  });
  return result.ok ? result.data : null;
}

function adminBackendActionError(error: unknown, action: string): Error {
  if (error instanceof Error) {
    if (error.message === "fetch failed" || error.message === "Request timed out") {
      return new Error(
        `Backend unreachable — could not ${action}. Start the API (npm run dev:backend or npm run stack:up) and verify API_URL on the Next server.`,
      );
    }
    return error;
  }
  return new Error(`Could not ${action}.`);
}

export async function fetchAdminSources(): Promise<AdminSourceStat[]> {
  const result = await fetchJsonSafe<AdminSourceStat[]>(`${API_BASE}/admin/sources`, {
    headers: adminHeaders(),
    cache: "no-store",
    timeoutMs: ADMIN_SOURCES_LIST_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw adminBackendActionError(result.error, "load RSS feeds");
  }
  return result.data;
}

const INGEST_POLL_MS = 2000;
const INGEST_POLL_MAX_MS = 15 * 60 * 1000;

async function wait(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollIngestJob(jobId: string): Promise<IngestResponse> {
  const started = Date.now();
  while (Date.now() - started < INGEST_POLL_MAX_MS) {
    const status = await fetchAdminIngestJobStatus(jobId);
    if (status.status === "SUCCESS" && status.result) {
      return status.result;
    }
    if (status.status === "FAILURE") {
      throw new Error(status.error ?? "Ingest job failed.");
    }
    await wait(INGEST_POLL_MS);
  }
  throw new Error("Ingest timed out waiting for the worker.");
}

export async function triggerAdminIngest(): Promise<IngestResponse> {
  const started = await startAdminIngest();
  if (started.kind === "queued") {
    return pollIngestJob(started.accepted.job_id);
  }
  return started.result;
}

export async function fetchAdminIngestRuns(): Promise<AdminIngestRun[] | null> {
  const result = await fetchJsonSafe<AdminIngestRun[]>(`${API_BASE}/admin/ingest-runs`, {
    headers: adminHeaders(),
    cache: "no-store",
    timeoutMs: ADMIN_INGEST_OPS_TIMEOUT_MS,
  });
  return result.ok ? result.data : null;
}

export async function fetchAdminIngestSchedule(): Promise<AdminIngestSchedule | null> {
  const result = await fetchJsonSafe<AdminIngestSchedule>(`${API_BASE}/admin/ingest-schedule`, {
    headers: adminHeaders(),
    cache: "no-store",
    timeoutMs: ADMIN_INGEST_OPS_TIMEOUT_MS,
  });
  return result.ok ? result.data : null;
}

export async function updateAdminIngestSchedule(intervalMinutes: number): Promise<AdminIngestSchedule> {
  const response = await fetch(`${API_BASE}/admin/ingest-schedule`, {
    method: "PATCH",
    headers: { ...adminHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({ interval_minutes: intervalMinutes }),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail || `Update ingest schedule failed (${response.status})`);
  }
  return (await response.json()) as AdminIngestSchedule;
}

export async function createAdminSource(payload: {
  name: string;
  feed_url?: string;
  bias_score?: number | null;
  ingest_mode?: "rss" | "file";
}): Promise<AdminSourceStat> {
  const result = await fetchJsonSafe<AdminSourceStat>(`${API_BASE}/admin/sources`, {
    method: "POST",
    headers: { ...adminHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    timeoutMs: API_WRITE_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw adminBackendActionError(result.error, "add RSS feed");
  }
  return result.data;
}

export async function importAdminSourceFile(
  sourceId: number,
  file: Blob | Buffer,
  filename: string,
): Promise<IngestResponse> {
  const form = new FormData();
  const blob =
    file instanceof Blob ? file : new Blob([new Uint8Array(file)]);
  form.append("file", blob, filename);
  const result = await fetchJsonSafe<IngestResponse>(`${API_BASE}/admin/sources/${sourceId}/import`, {
    method: "POST",
    headers: adminHeaders(),
    body: form,
    cache: "no-store",
    timeoutMs: ADMIN_SOURCE_INGEST_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw adminBackendActionError(result.error, "import feed file");
  }
  return result.data;
}

export async function updateAdminSource(
  sourceId: number,
  payload: { feed_url?: string; bias_score?: number | null; ingest_mode?: "rss" | "file" },
): Promise<AdminSourceStat> {
  const result = await fetchJsonSafe<AdminSourceStat>(`${API_BASE}/admin/sources/${sourceId}`, {
    method: "PATCH",
    headers: { ...adminHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    timeoutMs: API_WRITE_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw adminBackendActionError(result.error, "update RSS feed");
  }
  return result.data;
}

export async function removeAdminSource(sourceId: number): Promise<AdminSourceStat> {
  const result = await fetchJsonSafe<AdminSourceStat>(`${API_BASE}/admin/sources/${sourceId}`, {
    method: "DELETE",
    headers: adminHeaders(),
    cache: "no-store",
    timeoutMs: API_WRITE_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw adminBackendActionError(result.error, "remove RSS feed");
  }
  return result.data;
}

const ADMIN_SOURCE_INGEST_TIMEOUT_MS = 5 * 60 * 1000;

export async function triggerAdminSourceIngest(sourceId: number): Promise<IngestResponse> {
  const result = await fetchJsonSafe<IngestResponse>(`${API_BASE}/admin/sources/${sourceId}/ingest`, {
    method: "POST",
    headers: adminHeaders(),
    cache: "no-store",
    timeoutMs: ADMIN_SOURCE_INGEST_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw adminBackendActionError(result.error, "fetch RSS feed");
  }
  return result.data;
}

async function probeApiHealth(origin: string): Promise<boolean> {
  const result = await fetchJsonSafe<{ status?: string }>(`${origin}/health`, {
    cache: "no-store",
    timeoutMs: ADMIN_HEALTH_TIMEOUT_MS,
  });
  return result.ok;
}

const getApiHealthCached = unstable_cache(probeApiHealth, ["api-health"], {
  revalidate: ADMIN_OVERVIEW_REVALIDATE_SEC,
});

export async function fetchApiHealth(): Promise<boolean> {
  const origin = serverApiOrigin();
  if (process.env.NODE_ENV === "development") {
    return probeApiHealth(origin);
  }
  return getApiHealthCached(origin);
}
