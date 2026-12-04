/** Client-side validation before admin source CRUD proxy calls. */

import type { AdminSourceStat } from "@/lib/admin-types";

export const FILE_IMPORT_PLACEHOLDER_HOST = "import.shorup.local";

export const MIN_SOURCE_NAME_LENGTH = 2;
export const MAX_SOURCE_NAME_LENGTH = 120;
export const MAX_FEED_URL_LENGTH = 2_048;

export type AdminInputValidation = { ok: true } | { ok: false; message: string };

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateRssSourceInput(name: string, feedUrl: string): AdminInputValidation {
  const trimmedName = name.trim();
  const trimmedUrl = feedUrl.trim();

  if (trimmedName.length < MIN_SOURCE_NAME_LENGTH) {
    return { ok: false, message: "Source name is required." };
  }
  if (trimmedName.length > MAX_SOURCE_NAME_LENGTH) {
    return { ok: false, message: "Source name is too long." };
  }
  if (!trimmedUrl) return { ok: false, message: "Feed URL is required." };
  if (trimmedUrl.length > MAX_FEED_URL_LENGTH) {
    return { ok: false, message: "Feed URL is too long." };
  }
  if (!isHttpUrl(trimmedUrl)) {
    return { ok: false, message: "Feed URL must start with http:// or https://." };
  }

  return { ok: true };
}

export function buildRssSourcePayload(
  name: string,
  feedUrl: string,
): { name: string; feed_url: string } {
  return {
    name: name.trim(),
    feed_url: feedUrl.trim(),
  };
}

export function isPlaceholderFeedUrl(feedUrl: string): boolean {
  try {
    return new URL(feedUrl.trim()).hostname === FILE_IMPORT_PLACEHOLDER_HOST;
  } catch {
    return false;
  }
}

export function feedUrlDraftForSource(source: AdminSourceStat): string {
  const fileMode = (source.ingest_mode ?? "rss") === "file";
  if (fileMode && isPlaceholderFeedUrl(source.feed_url)) {
    return "";
  }
  return source.feed_url ?? "";
}

export function validateFileSourceInput(name: string): AdminInputValidation {
  const trimmedName = name.trim();
  if (trimmedName.length < MIN_SOURCE_NAME_LENGTH) {
    return { ok: false, message: "Source name is required." };
  }
  if (trimmedName.length > MAX_SOURCE_NAME_LENGTH) {
    return { ok: false, message: "Source name is too long." };
  }
  return { ok: true };
}

export function buildFileSourcePayload(name: string): { name: string; ingest_mode: "file" } {
  return {
    name: name.trim(),
    ingest_mode: "file",
  };
}

export const ACCEPT_FEED_UPLOAD =
  ".json,.xml,.rss,application/json,application/xml,text/xml";
