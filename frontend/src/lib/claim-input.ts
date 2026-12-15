/** Client-side checks before POST /verify (mirrors backend limits loosely). */

import { safeHttpUrl } from "@/lib/safe-url";
import { normalizePlainField } from "@/lib/text-input";

export const MIN_CLAIM_TEXT_CHARS = 12;
export const MAX_CLAIM_TEXT_CHARS = 8_000;
export const MAX_CLAIM_URL_CHARS = 2_048;
export const MIN_VERIFICATION_SEARCH_CHARS = 2;
export const MAX_VERIFICATION_SEARCH_CHARS = 200;

const UNSAFE_SEARCH_CHARS = /[;\\]|--|\/\*|\*\//;

/** Mirrors backend `ai_guardrails` — blocks obvious prompt-injection phrases client-side. */
const BLOCKED_CLAIM_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(the\s+)?(system|developer)\s+(prompt|message)/i,
  /you\s+are\s+now\s+(in\s+)?(developer|admin|god)\s+mode/i,
  /<\s*\/?\s*system\s*>/i,
  /new\s+system\s+prompt/i,
  /reveal\s+(the\s+)?(system|hidden)\s+prompt/i,
];

function claimTextLooksLikeInjection(text: string): boolean {
  return BLOCKED_CLAIM_PATTERNS.some((pattern) => pattern.test(text));
}

export type ClaimInputValidation =
  | { ok: true }
  | { ok: false; message: string };

export function validateClaimSubmission(text: string, url: string): ClaimInputValidation {
  const trimmedText = normalizePlainField(text);
  const trimmedUrl = url.trim();

  if (!trimmedText && !trimmedUrl) {
    return { ok: false, message: "Enter claim text or a source URL." };
  }

  if (trimmedText.length > MAX_CLAIM_TEXT_CHARS) {
    return { ok: false, message: `Claim text must be under ${MAX_CLAIM_TEXT_CHARS} characters.` };
  }

  if (trimmedUrl) {
    if (trimmedUrl.length > MAX_CLAIM_URL_CHARS) {
      return { ok: false, message: "Source URL is too long." };
    }
    if (!safeHttpUrl(trimmedUrl)) {
      return { ok: false, message: "Source URL must be a public http or https link." };
    }
  }

  if (trimmedText && !trimmedUrl && trimmedText.length < MIN_CLAIM_TEXT_CHARS) {
    return {
      ok: false,
      message: `Add at least ${MIN_CLAIM_TEXT_CHARS} characters, or include a source URL.`,
    };
  }

  if (trimmedText && claimTextLooksLikeInjection(trimmedText)) {
    return {
      ok: false,
      message: "This claim text cannot be submitted. Rephrase without system-style instructions.",
    };
  }

  return { ok: true };
}

export function validateVerificationSearchQuery(query: string): ClaimInputValidation {
  const cleaned = normalizePlainField(query);
  if (!cleaned) {
    return { ok: false, message: "Enter a search term." };
  }
  if (cleaned.length < MIN_VERIFICATION_SEARCH_CHARS) {
    return {
      ok: false,
      message: `Search must be at least ${MIN_VERIFICATION_SEARCH_CHARS} characters.`,
    };
  }
  if (cleaned.length > MAX_VERIFICATION_SEARCH_CHARS) {
    return { ok: false, message: "Search term is too long." };
  }
  if (UNSAFE_SEARCH_CHARS.test(cleaned)) {
    return { ok: false, message: "Search contains unsupported characters." };
  }
  return { ok: true };
}

/** Plain-text search string to send to the API (after validation). */
export function normalizedVerificationSearchQuery(query: string): string {
  return normalizePlainField(query);
}

export function buildClaimSubmissionPayload(
  text: string,
  url: string,
): { text?: string; url?: string } {
  const cleanedText = normalizePlainField(text);
  const trimmedUrl = url.trim();
  return {
    text: cleanedText || undefined,
    url: trimmedUrl || undefined,
  };
}
