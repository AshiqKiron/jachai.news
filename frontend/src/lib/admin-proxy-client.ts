/**
 * Browser calls to Next.js /api/admin/* routes (session cookie auth).
 * Uses the same safe fetch helpers as public API reads.
 */

import { API_WRITE_TIMEOUT_MS, fetchJsonSafe } from "@/lib/api-resilience";

/** Server may poll Celery ingest jobs for up to ~15 minutes. */
export const ADMIN_INGEST_CLIENT_TIMEOUT_MS = 16 * 60 * 1000;
/** Full source catalog (seed + custom) can be slow on hosted Postgres. */
export const ADMIN_SOURCES_CLIENT_TIMEOUT_MS = 20_000;
/** Matches server-side overview proxy timeout (hosted Supabase round-trips). */
export const ADMIN_OVERVIEW_CLIENT_TIMEOUT_MS = 20_000;

function requestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    if (error.message === "fetch failed" || error.message === "Request timed out") {
      return "Could not reach the admin API. Check that the app server is running and refresh the page.";
    }
    return error.message;
  }
  return fallback;
}

export async function postAdminRoute<T>(
  path: string,
  body?: unknown,
  timeoutMs: number = API_WRITE_TIMEOUT_MS,
): Promise<T> {
  const result = await fetchJsonSafe<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    timeoutMs,
  });
  if (!result.ok) {
    throw new Error(requestErrorMessage(result.error, "Request failed."));
  }
  return result.data;
}

export async function deleteAdminRoute(path: string): Promise<void> {
  const result = await fetchJsonSafe<unknown>(path, {
    method: "DELETE",
    timeoutMs: API_WRITE_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw new Error(requestErrorMessage(result.error, "Request failed."));
  }
}

export async function getAdminRoute<T>(
  path: string,
  timeoutMs: number = ADMIN_SOURCES_CLIENT_TIMEOUT_MS,
): Promise<T> {
  const result = await fetchJsonSafe<T>(path, { method: "GET", timeoutMs });
  if (!result.ok) {
    throw new Error(requestErrorMessage(result.error, "Request failed."));
  }
  return result.data;
}

export async function postAdminFormRoute<T>(
  path: string,
  form: FormData,
  timeoutMs: number = API_WRITE_TIMEOUT_MS,
): Promise<T> {
  const result = await fetchJsonSafe<T>(path, {
    method: "POST",
    body: form,
    timeoutMs,
  });
  if (!result.ok) {
    throw new Error(requestErrorMessage(result.error, "Request failed."));
  }
  return result.data;
}

export async function patchAdminRoute<T>(path: string, body: unknown): Promise<T> {
  const result = await fetchJsonSafe<T>(path, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs: API_WRITE_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw new Error(requestErrorMessage(result.error, "Request failed."));
  }
  return result.data;
}
