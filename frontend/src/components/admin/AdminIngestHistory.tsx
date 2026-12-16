"use client";

import { useCallback, useEffect, useState } from "react";

import type { AdminIngestRun } from "@/lib/admin-types";

type Props = {
  initialRuns?: AdminIngestRun[];
};

function formatWhen(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}

function triggerLabel(trigger: AdminIngestRun["trigger"]): string {
  if (trigger === "automatic") return "Automatic";
  if (trigger === "cli") return "CLI";
  return "Manual";
}

function statusLabel(status: AdminIngestRun["status"]): string {
  if (status === "success") return "Successful";
  if (status === "partial") return "Partial";
  return "Failed";
}

function statusClass(status: AdminIngestRun["status"]): string {
  if (status === "success") return "bg-emerald-500/15 text-emerald-300";
  if (status === "partial") return "bg-amber-500/15 text-amber-200";
  return "bg-red-500/15 text-red-300";
}

function mergeIngestRuns(current: AdminIngestRun[], incoming: AdminIngestRun[]): AdminIngestRun[] {
  if (incoming.length === 0) return current;
  const byId = new Map<number, AdminIngestRun>();
  for (const run of [...current, ...incoming]) {
    byId.set(run.id, run);
  }
  return [...byId.values()].sort((a, b) => {
    const delta = (b.finished_at ?? "").localeCompare(a.finished_at ?? "");
    return delta !== 0 ? delta : b.id - a.id;
  });
}

function runOutcomeLine(run: AdminIngestRun): string {
  const when = formatWhen(run.finished_at);
  const how = triggerLabel(run.trigger);
  if (run.status === "failed") {
    return `${when} (${how}) — Failed.`;
  }
  if (run.status === "partial") {
    const feeds = run.sources_failed === 1 ? "1 feed failed" : `${run.sources_failed} feeds failed`;
    return `${when} (${how}) — Partial. ${feeds}, ${run.articles_created} new articles.`;
  }
  const unchanged = run.feeds_not_modified > 0 ? `, ${run.feeds_not_modified} feeds unchanged` : "";
  return `${when} (${how}) — Successful. ${run.articles_created} new articles (${run.articles_fetched} fetched${unchanged}).`;
}

function fetchSummary(runs: AdminIngestRun[]): string {
  const last = runs[0];
  if (!last) {
    return "No fetch recorded yet. Rows appear after a full pull, Fetch now on a source, or Celery beat.";
  }
  return `Last fetch: ${runOutcomeLine(last)}`;
}

export function AdminIngestHistory({ initialRuns = [] }: Props) {
  const [runs, setRuns] = useState<AdminIngestRun[]>(initialRuns);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/ingest-runs", { cache: "no-store" });
      if (!response.ok) {
        if (response.status !== 404) {
          setRefreshError("Could not refresh ingest history.");
        }
        return;
      }
      const data = (await response.json()) as AdminIngestRun[];
      if (!Array.isArray(data)) return;
      setRuns((current) => mergeIngestRuns(current, data));
      setRefreshError(null);
    } catch {
      setRefreshError("Could not refresh ingest history.");
    }
  }, []);

  useEffect(() => {
    void load();
    function onRefresh() {
      void load();
    }
    window.addEventListener("shorup:admin-refresh", onRefresh);
    return () => window.removeEventListener("shorup:admin-refresh", onRefresh);
  }, [load]);

  useEffect(() => {
    setRuns((current) => mergeIngestRuns(current, initialRuns));
  }, [initialRuns]);

  return (
    <div className="mt-5">
      <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Recent fetches</p>
      <p className="mt-2 text-sm text-zinc-300">{fetchSummary(runs)}</p>
      <p className="mt-1 text-xs text-zinc-500">
        Successful means the pull finished and every live feed responded. Partial means some feeds failed.
        Failed means the run stopped or every live feed failed. Times are Bangladesh.
      </p>
      {refreshError ? <p className="mt-2 text-sm text-amber-300">{refreshError}</p> : null}
      <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-800">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-ink-900/80 text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Finished</th>
              <th className="px-4 py-3 font-medium">How</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">New articles</th>
              <th className="px-4 py-3 font-medium">Fetched</th>
              <th className="px-4 py-3 font-medium">Feeds unchanged</th>
              <th className="px-4 py-3 font-medium">Feeds failed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800 text-zinc-200">
            {runs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-zinc-500">
                  No ingest runs yet. The next automatic or manual pull will show up here.
                </td>
              </tr>
            ) : (
              runs.map((run) => (
                <tr key={run.id} className="align-top">
                  <td className="px-4 py-3 whitespace-nowrap text-zinc-100">
                    {formatWhen(run.finished_at)}
                    {run.error ? <p className="mt-1 max-w-xs text-xs text-amber-300/90">{run.error}</p> : null}
                  </td>
                  <td className="px-4 py-3 text-zinc-300">{triggerLabel(run.trigger)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(run.status)}`}>
                      {statusLabel(run.status)}
                    </span>
                  </td>
                  <td className="px-4 py-3">{run.articles_created}</td>
                  <td className="px-4 py-3">{run.articles_fetched}</td>
                  <td className="px-4 py-3">{run.feeds_not_modified}</td>
                  <td className="px-4 py-3">{run.sources_failed}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
