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

function preferRuns(current: AdminIngestRun[], incoming: AdminIngestRun[]): AdminIngestRun[] {
  const currentStamp = current[0]?.finished_at ?? "";
  const incomingStamp = incoming[0]?.finished_at ?? "";
  if (incomingStamp > currentStamp) return incoming;
  if (incomingStamp === currentStamp && incoming.length > current.length) return incoming;
  return current.length === 0 ? incoming : current;
}

function automaticSummary(runs: AdminIngestRun[]): string {
  const last = runs.find((run) => run.trigger === "automatic");
  if (!last) {
    return "No automatic fetch recorded yet. Rows appear after Celery beat finishes a pull, or after you run ingest.";
  }
  const when = formatWhen(last.finished_at);
  if (last.status === "failed") {
    return `Last automatic fetch: ${when} — Failed.`;
  }
  if (last.status === "partial") {
    const feeds = last.sources_failed === 1 ? "1 feed failed" : `${last.sources_failed} feeds failed`;
    return `Last automatic fetch: ${when} — Partial. ${feeds}, ${last.articles_created} new articles.`;
  }
  const unchanged = last.feeds_not_modified > 0 ? `, ${last.feeds_not_modified} feeds unchanged` : "";
  return `Last automatic fetch: ${when} — Successful. ${last.articles_created} new articles (${last.articles_fetched} fetched${unchanged}).`;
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
      setRuns((current) => preferRuns(current, data));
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
    setRuns((current) => preferRuns(current, initialRuns));
  }, [initialRuns]);

  return (
    <div className="mt-5">
      <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Recent fetches</p>
      <p className="mt-2 text-sm text-zinc-300">{automaticSummary(runs)}</p>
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
