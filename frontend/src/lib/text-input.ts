/** Shared plain-text sanitization for user-editable fields (names, labels, search). */

export const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;
const ZERO_WIDTH_CHARS = /[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;

export function stripHtmlTags(value: string): string {
  return value.replace(/<[^>]*>/g, "");
}

export function stripInvisibleAndControls(value: string): string {
  return value.replace(ZERO_WIDTH_CHARS, "").replace(CONTROL_CHARS, "");
}

export function containsHtmlOrControlChars(value: string): boolean {
  return CONTROL_CHARS.test(value) || /[<>]/.test(value);
}

/** Trim, drop markup/invisible characters, collapse runs of spaces. */
export function normalizePlainField(value: string): string {
  return stripInvisibleAndControls(stripHtmlTags(value))
    .trim()
    .replace(/\s{2,}/g, " ");
}