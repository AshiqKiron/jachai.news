import "server-only";

import { SERVER_API_BASE } from "@/lib/api-base";
import { parseApiErrorBody } from "@/lib/api-resilience";
import type { IngestAccepted, IngestJobStatus, IngestResponse } from "@/lib/admin-types";

const API_BASE = SERVER_API_BASE;

function ingestHeaders(): HeadersInit {
  const headers: HeadersInit = { Accept: "application/json" };
  const ingestKey = process.env.INGEST_API_KEY;
  if (ingestKey) headers["X-Ingest-Key"] = ingestKey;
  return headers;
}

export type StartAdminIngestResult =
  | { kind: "queued"; accepted: IngestAccepted }
  | { kind: "completed"; result: IngestResponse };

export async function fetchActiveAdminIngestJob(): Promise<IngestJobStatus | null> {
  const response = await fetch(`${API_BASE}/ingest/jobs/current`, {
    headers: ingestHeaders(),
    cache: "no-store",
  });
  if (response.status === 204) return null;
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(parseApiErrorBody(detail, `Ingest status failed (${response.status})`));
  }
  return (await response.json()) as IngestJobStatus;
}

export async function fetchAdminIngestJobStatus(jobId: string): Promise<IngestJobStatus> {
  const response = await fetch(`${API_BASE}/ingest/jobs/${jobId}`, {
    headers: ingestHeaders(),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(parseApiErrorBody(detail, `Ingest status failed (${response.status})`));
  }
  return (await response.json()) as IngestJobStatus;
}

export async function startAdminIngest(): Promise<StartAdminIngestResult> {
  const response = await fetch(`${API_BASE}/ingest`, {
    method: "POST",
    headers: ingestHeaders(),
    cache: "no-store",
  });
  if (response.status === 202) {
    const accepted = (await response.json()) as IngestAccepted;
    return { kind: "queued", accepted };
  }
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(parseApiErrorBody(detail, `Ingest failed (${response.status})`));
  }
  const result = (await response.json()) as IngestResponse;
  return { kind: "completed", result };
}