/**
 * Next.js sometimes leaves a non-ASCII `params.slug` percent-encoded.
 * Encoding that string again looks up `%25E0%25A6…` and misses the stored cluster slug.
 * Decode at most twice so a single- or double-encoded path matches the database row.
 */
export function decodeRouteSlug(slug: string): string {
  let current = slug;
  for (let pass = 0; pass < 2; pass += 1) {
    if (!current.includes("%")) return current;
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) return current;
      current = decoded;
    } catch {
      return current;
    }
  }
  return current;
}

export function encodeRouteSlug(slug: string): string {
  return encodeURIComponent(decodeRouteSlug(slug));
}
