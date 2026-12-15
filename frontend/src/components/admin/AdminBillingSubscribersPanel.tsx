"use client";

import { useCallback, useEffect, useState } from "react";

import {
  deleteAdminRoute,
  getAdminRoute,
  patchAdminRoute,
} from "@/lib/admin-proxy-client";
import type {
  AdminBillingSubscriberRecord,
  AdminBillingSubscribersListResponse,
} from "@/lib/admin-billing-types";
import { formatPlanPrice } from "@/lib/subscription-plans";
import type { SubscriptionPlan } from "@/lib/database.types";

function formatWhen(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}

function planLabel(plan: SubscriptionPlan): string {
  if (plan === "day") return "Day pass";
  if (plan === "yearly") return "Yearly";
  return "Monthly";
}

function statusBadgeClass(active: boolean, status: string): string {
  if (active) return "bg-emerald-950/50 text-emerald-200 border-emerald-800/60";
  if (status === "expired" || status === "canceled") {
    return "bg-zinc-800/80 text-zinc-400 border-zinc-700";
  }
  return "bg-amber-950/40 text-amber-200 border-amber-800/50";
}

type Props = {
  supabaseConfigured: boolean;
};

export function AdminBillingSubscribersPanel({ supabaseConfigured }: Props) {
  const [subscribers, setSubscribers] = useState<AdminBillingSubscriberRecord[]>([]);
  const [configured, setConfigured] = useState(supabaseConfigured);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [actingUserId, setActingUserId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await getAdminRoute<AdminBillingSubscribersListResponse>(
        "/api/admin/billing/subscribers",
      );
      setConfigured(payload.configured);
      setSubscribers(payload.subscribers);
      if (payload.error) setError(payload.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load subscribers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function replaceSubscriber(updated: AdminBillingSubscriberRecord) {
    setSubscribers((prev) =>
      prev.map((row) => (row.userId === updated.userId ? updated : row)),
    );
  }

  async function handleExtend(row: AdminBillingSubscriberRecord) {
    const confirmed = window.confirm(
      `Extend Pro for ${row.email} by one ${planLabel(row.plan)} period?`,
    );
    if (!confirmed) return;

    setActingUserId(row.userId);
    setError(null);
    setMessage(null);
    try {
      const payload = await patchAdminRoute<{ subscriber: AdminBillingSubscriberRecord }>(
        "/api/admin/billing/subscribers/" + encodeURIComponent(row.userId),
        { action: "extend" },
      );
      replaceSubscriber(payload.subscriber);
      setMessage(`Extended subscription for ${row.email} until ${formatWhen(payload.subscriber.periodEnd)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not extend subscription.");
    } finally {
      setActingUserId(null);
    }
  }

  async function handleRemoveSubscription(row: AdminBillingSubscriberRecord) {
    const confirmed = window.confirm(
      `Remove Pro subscription for ${row.email}? They keep their account but lose Pro access.`,
    );
    if (!confirmed) return;

    setActingUserId(row.userId);
    setError(null);
    setMessage(null);
    try {
      await deleteAdminRoute(
        "/api/admin/billing/subscribers/" + encodeURIComponent(row.userId),
      );
      setSubscribers((prev) => prev.filter((item) => item.userId !== row.userId));
      setMessage(`Removed subscription for ${row.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove subscription.");
    } finally {
      setActingUserId(null);
    }
  }

  async function handleDeleteUser(row: AdminBillingSubscriberRecord) {
    const confirmed = window.confirm(
      `Delete account ${row.email}? This removes auth, profile, subscription, and billing history.`,
    );
    if (!confirmed) return;

    setActingUserId(row.userId);
    setError(null);
    setMessage(null);
    try {
      await deleteAdminRoute(
        "/api/admin/billing/subscribers/" +
          encodeURIComponent(row.userId) +
          "?account=1",
      );
      setSubscribers((prev) => prev.filter((item) => item.userId !== row.userId));
      setMessage(`Deleted user ${row.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete user.");
    } finally {
      setActingUserId(null);
    }
  }

  if (!configured) {
    return (
      <p className="rounded-xl border border-amber-900/50 bg-amber-950/30 p-4 text-sm text-amber-200">
        Paid subscribers require Supabase. Set{" "}
        <code className="text-amber-100">SUPABASE_SERVICE_ROLE_KEY</code> on the Next server.
      </p>
    );
  }

  const activeCount = subscribers.filter((row) => row.isActivePro).length;

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-800 bg-ink-900/50 p-4">
          <p className="text-xs uppercase tracking-widest text-zinc-500">Subscription rows</p>
          <p className="mt-2 text-2xl font-medium text-zinc-50">
            {loading ? "…" : String(subscribers.length)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-ink-900/50 p-4">
          <p className="text-xs uppercase tracking-widest text-zinc-500">Active Pro</p>
          <p className="mt-2 text-2xl font-medium text-zinc-50">
            {loading ? "…" : String(activeCount)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-ink-900/50 p-4">
          <p className="text-xs uppercase tracking-widest text-zinc-500">Expired / inactive</p>
          <p className="mt-2 text-2xl font-medium text-zinc-50">
            {loading ? "…" : String(subscribers.length - activeCount)}
          </p>
        </div>
      </section>

      {error ? (
        <p className="rounded-xl border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-200">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-xl border border-emerald-900/40 bg-emerald-950/20 p-4 text-sm text-emerald-100">
          {message}
        </p>
      ) : null}

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium uppercase tracking-widest text-zinc-500">
            Paid subscribers
          </h2>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="text-xs text-accent hover:underline disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
        <div className="overflow-x-auto rounded-xl border border-zinc-800">
          <table className="min-w-full text-left text-sm text-zinc-300">
            <thead className="border-b border-zinc-800 bg-ink-900/80 text-xs uppercase tracking-widest text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Plan</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Subscribed</th>
                <th className="px-4 py-3 font-medium">Expires</th>
                <th className="px-4 py-3 font-medium">Last payment</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {loading && subscribers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-zinc-500">
                    Loading subscribers…
                  </td>
                </tr>
              ) : null}
              {!loading && subscribers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-zinc-500">
                    No subscription rows yet.
                  </td>
                </tr>
              ) : null}
              {subscribers.map((row) => {
                const busy = actingUserId === row.userId;
                return (
                  <tr key={row.userId} className="bg-ink-900/30">
                    <td className="px-4 py-3">
                      <p className="text-zinc-100">{row.email}</p>
                      {row.displayName ? (
                        <p className="text-xs text-zinc-500">{row.displayName}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{planLabel(row.plan)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-xs ${statusBadgeClass(row.isActivePro, row.status)}`}
                      >
                        {row.isActivePro ? "Active" : row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-zinc-400">
                      {formatWhen(row.subscribedAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-zinc-400">
                      {formatWhen(row.periodEnd)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-zinc-400">
                      {row.lastPayment ? (
                        <span>
                          {formatPlanPrice(row.lastPayment.amountBdt)}{" "}
                          <span className="text-zinc-600">·</span>{" "}
                          {formatWhen(row.lastPayment.paidAt)}
                        </span>
                      ) : (
                        <span className="text-zinc-600">Manual / no charge</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1 text-xs">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleExtend(row)}
                          className="text-left text-accent hover:underline disabled:opacity-50"
                        >
                          {busy ? "Working…" : "Extend"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemoveSubscription(row)}
                          className="text-left text-amber-400 hover:underline disabled:opacity-50"
                        >
                          Remove Pro
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteUser(row)}
                          className="text-left text-red-400 hover:underline disabled:opacity-50"
                        >
                          Delete user
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}