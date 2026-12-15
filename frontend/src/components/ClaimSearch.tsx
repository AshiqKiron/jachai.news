"use client";

import Link from "next/link";
import { useState } from "react";

import {
  normalizedVerificationSearchQuery,
  validateVerificationSearchQuery,
} from "@/lib/claim-input";
import { searchVerifiedClaims, type VerifiedClaim } from "@/lib/verifications";

export function ClaimSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<VerifiedClaim[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [apiUnreachable, setApiUnreachable] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const validation = validateVerificationSearchQuery(query);
    if (!validation.ok) {
      setSearchError(validation.message);
      return;
    }
    const q = normalizedVerificationSearchQuery(query);
    setSearchError(null);
    setLoading(true);
    setSearched(true);
    setApiUnreachable(false);
    const data = await searchVerifiedClaims(q);
    setResults(data.items);
    setTotal(data.total);
    setApiUnreachable(!data.fromApi);
    setLoading(false);
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onSearch} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search verified claims…"
          className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-ink-950 px-3 py-2 text-sm text-zinc-100"
        />
        <button
          type="submit"
          disabled={loading || !validateVerificationSearchQuery(query).ok}
          className="rounded-lg border border-zinc-600 px-4 py-2 text-sm text-zinc-200 disabled:opacity-50 sm:shrink-0"
        >
          {loading ? "…" : "Search"}
        </button>
      </form>
      {searchError && <p className="text-xs text-red-400">{searchError}</p>}
      {searched && !apiUnreachable && (
        <p className="text-xs text-zinc-500">
          {total} match{total === 1 ? "" : "es"}
        </p>
      )}
      {apiUnreachable && (
        <p className="text-xs text-amber-200/90">Search is unavailable — the verification API may be offline.</p>
      )}
      <ul className="space-y-2">
        {results.map((item) => (
          <li key={item.id}>
            <Link href={`/verify/${item.slug}`} className="text-sm text-zinc-300 hover:text-white">
              {item.claim_text}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
