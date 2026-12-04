"use client";

import type { AdminSourceStat, IngestSourceOutcome } from "@/lib/admin-types";

type OutletDisplayStatus = IngestSourceOutcome["status"] | "pending";

type Props = {
  running: boolean;
  progressPercent: number | null;
  statusLabel: string | null;
  sources: AdminSourceStat[];
  outcomes: IngestSourceOutcome[];
};

function StatusMark({ status, running }: { status: OutletDisplayStatus; running: boolean }) {
  if (status === "success") {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400" aria-hidden>
        ✓
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-500/20 text-red-400" aria-hidden>
        ✕
      </span>
    );
  }
  if (status === "skipped") {
    return (
      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/15 text-amber-300" aria-hidden>
        —
      </span>
    );
  }
  return (
    <span
      className={`inline-flex h-5 w-5 items-center justify-center rounded-full border border-zinc-600 text-zinc-500 ${running ? "animate-pulse" : ""}`}
      aria-hidden
    >
      ·
    </span>
  );
}

function outletStatusText(status: OutletDisplayStatus): string {
  if (status === "success") return "OK";
  if (status === "failed") return "Failed";
  if (status === "skipped") return "Skipped";
  return "Pending";
}

export function AdminIngestRunStatus({ running, progressPercent, statusLabel, sources, outcomes }: Props) {
  if (!running && outcomes.length === 0 && progressPercent === null && !statusLabel) {
    return null;
  }

  const outcomeById = new Map(outcomes.map((row) => [row.source_id, row]));
  const rows = sources
    .filter((source) => !source.disabled)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mt-4 space-y-4 rounded-lg border border-zinc-800/80 bg-ink-950/40 p-4">
      {statusLabel ? <p className="text-sm text-zinc-300">{statusLabel}</p> : null}
      <div className="h-2 overflow-hidden rounded-full bg-zinc-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPercent ?? undefined}>
        {progressPercent === null && running ? (
          <div className="h-full w-2/5 animate-pulse rounded-full bg-accent" />
        ) : (
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
            style={{ width: `${progressPercent ?? 0}%` }}
          />
        )}
      </div>
      {rows.length > 0 ? (
        <ul className="max-h-64 space-y-1.5 overflow-y-auto text-sm">
          {rows.map((source) => {
            const outcome = outcomeById.get(source.source_id);
            const displayStatus: OutletDisplayStatus = outcome?.status ?? "pending";
            return (
              <li key={source.source_id} className="flex items-start gap-2 text-zinc-300">
                <StatusMark status={displayStatus} running={running} />
                <div className="min-w-0 flex-1">
                  <span className="text-zinc-100">{source.name}</span>
                  <span className="ml-2 text-xs text-zinc-500">{outletStatusText(displayStatus)}</span>
                  {outcome?.error ? (
                    <p className="mt-0.5 text-xs text-amber-300/90">{outcome.error}</p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}