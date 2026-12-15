/** Allow only public http(s) URLs in href, img src, and outbound navigation. */

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

function isPrivateIPv4(packed: number): boolean {
  const a = packed >>> 24;
  const b = (packed >>> 16) & 0xff;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function ipv4Packed(parts: number[]): number | null {
  if (parts.length !== 4 || parts.some((part) => part < 0 || part > 255)) return null;
  return (((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0);
}

function isBlockedHost(hostname: string): boolean {
  let host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  if (/^0x[0-9a-f]+$/i.test(host)) return true;

  if (/^\d+$/.test(host)) {
    const value = Number(host);
    if (!Number.isSafeInteger(value) || value < 0 || value > 0xffffffff) return true;
    return isPrivateIPv4(value >>> 0);
  }

  const labels = host.split(".");
  if (labels.every((label) => /^\d+$/.test(label))) {
    if (labels.length !== 4) return true;
    if (labels.some((label) => label.length > 1 && label.startsWith("0"))) return true;
    const packed = ipv4Packed(labels.map((label) => Number(label)));
    return packed === null || isPrivateIPv4(packed);
  }

  if (host.includes(":")) {
    const bare = host.split("%")[0] ?? host;
    if (bare === "::" || bare === "::1") return true;
    if (bare.startsWith("::ffff:")) {
      const mapped = bare.slice("::ffff:".length);
      const mappedLabels = mapped.split(".");
      if (mappedLabels.length === 4 && mappedLabels.every((label) => /^\d+$/.test(label))) {
        const packed = ipv4Packed(mappedLabels.map((label) => Number(label)));
        return packed === null || isPrivateIPv4(packed);
      }
    }
    const head = Number.parseInt((bare.split(":")[0] || "0"), 16);
    if (Number.isNaN(head)) return true;
    if ((head & 0xfe00) === 0xfc00) return true;
    if ((head & 0xffc0) === 0xfe80) return true;
  }

  return false;
}

/** Public http(s) URL, or null when the value must not be used as a link or image. */
export function safeHttpUrl(
  value: string | null | undefined,
  options?: { allowPrivate?: boolean },
): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(CONTROL_CHARS, "");
  if (!trimmed || trimmed.includes("\\")) return null;
  const withScheme = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== "http:" && protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (!parsed.hostname) return null;
  if (!options?.allowPrivate && isBlockedHost(parsed.hostname)) return null;
  return parsed.href;
}

const IMAGE_EXT_ALLOW = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".avif",
  ".bmp",
  ".ico",
  ".jpe",
  ".jfif",
  ".pjpeg",
  ".pjp",
]);

/** Reject remote paths that end in a non-image extension (feeds may carry document URLs). */
export function isBlockedNonImagePath(pathname: string): boolean {
  const segment = pathname.split("/").pop()?.toLowerCase() ?? "";
  const dot = segment.lastIndexOf(".");
  if (dot <= 0) return false;
  const ext = segment.slice(dot);
  if (ext.length > 13 || !/^\.[a-z0-9]+$/.test(ext)) return false;
  return !IMAGE_EXT_ALLOW.has(ext);
}

/** Public http(s) image URL, or null when the path looks like a non-photo file. */
export function safeImageHttpUrl(value: string | null | undefined): string | null {
  const href = safeHttpUrl(value);
  if (!href) return null;
  try {
    if (isBlockedNonImagePath(new URL(href).pathname)) return null;
  } catch {
    return null;
  }
  return href;
}

/** Same-origin image path or a public http(s) image URL. */
export function safeImageSrc(value: string | null | undefined, fallback: string): string {
  const trimmed = value?.trim() ?? "";
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.includes("\\") &&
    !trimmed.includes("..") &&
    !CONTROL_CHARS.test(trimmed)
  ) {
    return trimmed;
  }
  return safeImageHttpUrl(trimmed) ?? fallback;
}

/** mailto links we generate for share/report. Rejects headers and nested schemes. */
export function safeMailtoUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.toLowerCase().startsWith("mailto:")) return null;
  if (CONTROL_CHARS.test(trimmed) || trimmed.includes("\\")) return null;
  const address = trimmed.slice("mailto:".length).split("?")[0] ?? "";
  if (!address.includes("@") || address.includes("/") || address.includes(":")) return null;
  return trimmed;
}

function pathHasUnsafeSegment(pathname: string): boolean {
  const segments = pathname.split("/");
  return segments.some((segment) => segment === ".." || segment === ".");
}

function decodedAppPathIsSafe(decoded: string): boolean {
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.startsWith("/\\")) return false;
  if (CONTROL_CHARS.test(decoded) || decoded.includes("\\")) return false;
  const path = decoded.split(/[?#]/)[0] ?? "";
  if (path.includes(":") || path.includes("@") || path.includes("//")) return false;
  if (pathHasUnsafeSegment(path)) return false;
  return true;
}

function fullyDecodedAppPath(value: string): string | null {
  let current = value.trim();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (!decodedAppPathIsSafe(current)) return null;
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) return current;
      current = decoded;
    } catch {
      return null;
    }
  }
  return decodedAppPathIsSafe(current) ? current : null;
}

/** Same-site path for ?next= after sign-in. Rejects protocol-relative and encoded bypasses. */
export function safeAuthRedirectPath(next: string | null | undefined, fallback = "/"): string {
  if (!next) return fallback;
  const safe = fullyDecodedAppPath(next);
  return safe ?? fallback;
}
