/** Client-side validation before admin source CRUD proxy calls. */

import type { AdminSourceStat } from "@/lib/admin-types";
import { safeHttpUrl } from "@/lib/safe-url";
import { containsHtmlOrControlChars, normalizePlainField } from "@/lib/text-input";

export const FILE_IMPORT_PLACEHOLDER_HOST = "import.shorup.local";

export const MIN_SOURCE_NAME_LENGTH = 2;
export const MAX_SOURCE_NAME_LENGTH = 120;
export const MAX_FEED_URL_LENGTH = 2_048;

export type AdminInputValidation = { ok: true } | { ok: false; message: string };

function validateSourceName(name: string): AdminInputValidation {
  const trimmedName = name.trim();
  if (trimmedName.length < MIN_SOURCE_NAME_LENGTH) {
    return { ok: false, message: "Source name is required." };
  }
  if (trimmedName.length > MAX_SOURCE_NAME_LENGTH) {
    return { ok: false, message: "Source name is too long." };
  }
  if (containsHtmlOrControlChars(trimmedName)) {
    return { ok: false, message: "Source name cannot include HTML or control characters." };
  }
  return { ok: true };
}

export function sanitizeSourceName(name: string): string {
  return normalizePlainField(name);
}

export function validateRssSourceInput(name: string, feedUrl: string): AdminInputValidation {
  const nameCheck = validateSourceName(name);
  if (!nameCheck.ok) return nameCheck;
  const trimmedName = name.trim();
  const trimmedUrl = feedUrl.trim();

  if (!trimmedUrl) return { ok: false, message: "Feed URL is required." };
  if (trimmedUrl.length > MAX_FEED_URL_LENGTH) {
    return { ok: false, message: "Feed URL is too long." };
  }
  if (!safeHttpUrl(trimmedUrl)) {
    return { ok: false, message: "Feed URL must be a public http or https link." };
  }

  return { ok: true };
}

export function buildRssSourcePayload(
  name: string,
  feedUrl: string,
): { name: string; feed_url: string } {
  return {
    name: sanitizeSourceName(name),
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
  return validateSourceName(name);
}

export function buildFileSourcePayload(name: string): { name: string; ingest_mode: "file" } {
  return {
    name: sanitizeSourceName(name),
    ingest_mode: "file",
  };
}

export const ACCEPT_FEED_UPLOAD =
  ".json,.xml,.rss,application/json,application/xml,text/xml";

const FEED_UPLOAD_SUFFIXES = [".json", ".xml", ".rss", ".csv"] as const;

export function validateFeedUploadFile(file: File): AdminInputValidation {
  const name = file.name.trim().toLowerCase();
  if (!name) return { ok: false, message: "Choose a feed file to upload." };
  if (!FEED_UPLOAD_SUFFIXES.some((suffix) => name.endsWith(suffix))) {
    return {
      ok: false,
      message: "Upload a JSON or RSS/XML feed file (.json, .rss, .xml, or .csv) — not a photo or PDF.",
    };
  }
  if (file.size === 0) return { ok: false, message: "The file is empty." };
  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    return { ok: false, message: "File is too large (max 15 MB)." };
  }
  return { ok: true };
}
