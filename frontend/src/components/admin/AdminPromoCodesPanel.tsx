"use client";

import { useCallback, useEffect, useState } from "react";

import {
  getAdminRoute,
  patchAdminRoute,
  postAdminRoute,
} from "@/lib/admin-proxy-client";
import type { AdminPromoCodeRecord, AdminPromoCodesListResponse } from "@/lib/admin-promo-types";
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

type Props = {
  supabaseConfigured: boolean;
};

export function AdminPromoCodesPanel({ supabaseConfigured }: Props) {
  const [codes, setCodes] = useState<AdminPromoCodeRecord[]>([]);
  const [configured, setConfigured] = useState(supabaseConfigured);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [percentOff, setPercentOff] = useState("20");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [creating, setCreating] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await getAdminRoute<AdminPromoCodesListResponse>("/api/admin/promo-codes");
      setConfigured(payload.configured);
      setCodes(payload.codes);
      if (payload.error) setError(payload.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load promo codes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    const pct = Number(percentOff);
    if (!Number.isFinite(pct) || pct < 1 || pct > 100) {
      setError("Discount must be between 1 and 100.");
      return;
    }
    let max: number | null = null;
    if (maxRedemptions.trim()) {
      max = Number(maxRedemptions);
      if (!Number.isInteger(max) || max < 1) {
        setError("Max uses must be a positive whole number.");
        return;
      }
    }

    setCreating(true);
    try {
      const payload = await postAdminRoute<{ code: AdminPromoCodeRecord }>("/api/admin/promo-codes", {
        label: label.trim() || undefined,
        code: customCode.trim() || undefined,
        percentOff: pct,
        maxRedemptions: max,
      });
      setCodes((prev) => [payload.code, ...prev]);
      setMessage(`Created promo code ${payload.code.code}.`);
      setLabel("");
      setCustomCode("");
      setPercentOff("20");
      setMaxRedemptions("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create promo code.");
    } finally {
      setCreating(false);
    }
  }

  async function toggleActive(record: AdminPromoCodeRecord) {
    setTogglingId(record.id);
    setMessage(null);
    setError(null);
    try {
      await patchAdminRoute(`/api/admin/promo-codes/${record.id}`, {
        isActive: !record.isActive,
      });
      setCodes((prev) =>
        prev.map((row) => (row.id === record.id ? { ...row, isActive: !row.isActive } : row)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update promo code.");
    } finally {
      setTogglingId(null);
    }
  }

  if (!configured) {
    return (
      <p className="rounded-xl border border-amber-900/50 bg-amber-950/30 p-4 text-sm text-amber-200">
        Promo codes need <code className="text-amber-100">SUPABASE_SERVICE_ROLE_KEY</code> on the
        Next server. Apply the <code className="text-amber-100">promo_codes</code> migration, then
        refresh.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-zinc-800 bg-ink-900/50 p-5">
        <h2 className="text-sm font-medium uppercase tracking-widest text-zinc-500">
          Generate promo code
        </h2>
        <p className="mt-2 text-sm text-zinc-400">
          Codes apply at checkout only; discounted amounts are calculated on the server. Leave code
          blank to auto-generate.
        </p>
        <form onSubmit={(e) => void handleCreate(e)} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-zinc-400">Internal label (optional)</span>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
              placeholder="e.g. Launch week"
              maxLength={120}
            />
          </label>
          <label className="block text-sm">
            <span className="text-zinc-400">Custom code (optional)</span>
            <input
              type="text"
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 font-mono text-zinc-100 uppercase"
              placeholder="KN-LAUNCH20"
              maxLength={32}
            />
          </label>
          <label className="block text-sm">
            <span className="text-zinc-400">Discount (% off)</span>
            <input
              type="number"
              min={1}
              max={100}
              value={percentOff}
              onChange={(e) => setPercentOff(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="text-zinc-400">Max redemptions (optional)</span>
            <input
              type="number"
              min={1}
              value={maxRedemptions}
              onChange={(e) => setMaxRedemptions(e.target.value)}
              className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-100"
              placeholder="Unlimited"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60 dark:text-black"
            >
              {creating ? "Creating…" : "Create promo code"}
            </button>
          </div>
        </form>
        {message ? <p className="mt-3 text-sm text-emerald-300">{message}</p> : null}
        {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-widest text-zinc-500">
          Promo codes &amp; usage
        </h2>
        {loading ? (
          <p className="text-sm text-zinc-500">Loading…</p>
        ) : codes.length === 0 ? (
          <p className="rounded-xl border border-zinc-800 bg-ink-900/50 p-4 text-sm text-zinc-400">
            No promo codes yet.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-zinc-800 bg-zinc-900/80 text-xs uppercase tracking-wide text-zinc-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Code</th>
                      <th className="px-4 py-3 font-medium">Off</th>
                      <th className="px-4 py-3 font-medium">Used</th>
                      <th className="px-4 py-3 font-medium">Plans</th>
                      <th className="px-4 py-3 font-medium">Valid until</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {codes.map((row) => {
                      const usedLabel =
                        row.maxRedemptions === null
                          ? String(row.redemptionCount)
                          : `${row.redemptionCount} / ${row.maxRedemptions}`;
                      return (
                        <tr key={row.id} className="bg-ink-900/30">
                          <td className="px-4 py-3">
                            <p className="font-mono font-medium text-zinc-100">{row.code}</p>
                            {row.label ? (
                              <p className="text-xs text-zinc-500">{row.label}</p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-zinc-200">{row.percentOff}%</td>
                          <td className="px-4 py-3 text-zinc-200">{usedLabel}</td>
                          <td className="px-4 py-3 text-zinc-400">
                            {row.allowedPlans?.length
                              ? row.allowedPlans.map(planLabel).join(", ")
                              : "All"}
                          </td>
                          <td className="px-4 py-3 text-zinc-400">{formatWhen(row.validUntil)}</td>
                          <td className="px-4 py-3">
                            <span
                              className={
                                row.isActive
                                  ? "text-emerald-300"
                                  : "text-zinc-500 line-through"
                              }
                            >
                              {row.isActive ? "Active" : "Off"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              disabled={togglingId === row.id}
                              onClick={() => void toggleActive(row)}
                              className="text-xs text-accent hover:underline disabled:opacity-50"
                            >
                              {row.isActive ? "Deactivate" : "Activate"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
          </div>
        )}
      </section>
    </div>
  );
}