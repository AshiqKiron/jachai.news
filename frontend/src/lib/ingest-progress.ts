import type { IngestJobStatus, IngestResponse } from "@/lib/admin-types";

export type IngestProgressSnapshot = {
  progressPercent: number | null;
  statusLabel: string;
  sourceOutcomes: IngestJobStatus["source_outcomes"];
};

export const INGEST_POLL_MS = 2000;
export const INGEST_POLL_MAX_MS = 15 * 60 * 1000;
export const INLINE_INGEST_JOB_ID = "inline";

function progressFromStatus(status: IngestJobStatus): number | null {
  const current = status.progress_current;
  const total = status.progress_total;
  if (typeof current === "number" && typeof total === "number" && total > 0) {
    return Math.min(100, Math.round((current / total) * 100));
  }
  if (status.status === "PENDING") return 2;
  if (status.status === "PROGRESS") return null;
  return null;
}

function labelFromStatus(status: IngestJobStatus): string {
  if (status.status === "PENDING") return "Queued on worker…";
  if (status.status === "PROGRESS") {
    const current = status.progress_current;
    const total = status.progress_total;
    if (typeof current === "number" && typeof total === "number" && total > 0) {
      return `Pulling feeds (${current} / ${total} outlets)…`;
    }
    return "Pulling feeds…";
  }
  if (status.status === "SUCCESS") return "Ingest finished.";
  return "Waiting for worker…";
}

const ACTIVE_INGEST_STATES = new Set(["PENDING", "RECEIVED", "STARTED", "PROGRESS", "RETRY"]);

export function isIngestJobActive(status: string): boolean {
  return ACTIVE_INGEST_STATES.has(status);
}

export function snapshotFromIngestStatus(status: IngestJobStatus): IngestProgressSnapshot {
  return {
    progressPercent: progressFromStatus(status),
    statusLabel: labelFromStatus(status),
    sourceOutcomes: status.source_outcomes ?? [],
  };
}

async function wait(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export class IngestPollCancelled extends Error {
  constructor() {
    super("Ingest poll cancelled.");
    this.name = "IngestPollCancelled";
  }
}

export async function pollAdminIngestJob(
  jobId: string,
  onUpdate: (snapshot: IngestProgressSnapshot) => void,
  fetchStatus: (id: string) => Promise<IngestJobStatus>,
  isCancelled?: () => boolean,
): Promise<IngestResponse> {
  const started = Date.now();
  while (Date.now() - started < INGEST_POLL_MAX_MS) {
    if (isCancelled?.()) throw new IngestPollCancelled();
    const status = await fetchStatus(jobId);
    if (isCancelled?.()) throw new IngestPollCancelled();
    onUpdate(snapshotFromIngestStatus(status));
    if (status.status === "SUCCESS" && status.result) {
      onUpdate({
        progressPercent: 100,
        statusLabel: "Ingest finished.",
        sourceOutcomes: status.result.source_outcomes ?? status.source_outcomes ?? [],
      });
      return status.result;
    }
    if (status.status === "FAILURE") {
      throw new Error(status.error ?? "Ingest job failed.");
    }
    await wait(INGEST_POLL_MS);
    if (isCancelled?.()) throw new IngestPollCancelled();
  }
  throw new Error("Ingest timed out waiting for the worker.");
}