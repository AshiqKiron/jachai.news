import { safeHttpUrl, safeMailtoUrl } from "@/lib/safe-url";
import {
  buildSocialShareUrl,
  buildStoryShareUrl,
  type SocialShareNetwork,
} from "@/lib/story-share";
import { storyShareCardPath } from "@/lib/story-share-card";

export type StoryShareRequest = {
  slug: string;
  title: string;
  text: string;
};

const cardCache = new Map<string, File>();

/** Headline, body, and link, in that order, with blanks dropped. */
export function storyShareCaption(title: string, text: string, pageUrl: string): string {
  const headline = title.trim();
  const body = text.trim();
  const parts: string[] = [];
  if (headline) parts.push(headline);
  if (body && body !== headline) parts.push(body);
  if (pageUrl) parts.push(pageUrl);
  return parts.join("\n\n");
}

function canShare(data: ShareData): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  if (typeof navigator.canShare !== "function") return !data.files?.length;
  try {
    return navigator.canShare(data);
  } catch {
    return false;
  }
}

function browserCanAttachImage(): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  try {
    const file = new File([new Uint8Array([137, 80, 78, 71])], "khatinews-card.png", {
      type: "image/png",
    });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function loadShareCardFile(slug: string): Promise<File | null> {
  const cached = cardCache.get(slug);
  if (cached) return cached;
  const response = await fetch(storyShareCardPath(slug), { credentials: "same-origin" });
  if (!response.ok) return null;
  const blob = await response.blob();
  if (blob.size === 0 || (blob.type && !blob.type.startsWith("image/"))) return null;
  const file = new File([blob], "khatinews-card.png", { type: blob.type || "image/png" });
  cardCache.set(slug, file);
  return file;
}

function openNetwork(network: SocialShareNetwork, href: string): void {
  const safe = network === "email" ? safeMailtoUrl(href) : safeHttpUrl(href);
  if (!safe) return;
  if (network === "email") {
    window.location.href = safe;
    return;
  }
  window.open(safe, "_blank", "noopener,noreferrer");
}

/**
 * Sends the headline, the body text, and the square card.
 * A file share keeps all three in one sheet. Otherwise the system sheet
 * carries the title, text, and link (the card is the link image), or a
 * network link opens with the same caption.
 */
export async function sendStoryShare(
  request: StoryShareRequest,
  network?: SocialShareNetwork,
): Promise<"shared" | "opened" | "aborted" | "failed"> {
  const pageUrl = buildStoryShareUrl(request.slug);
  const title = request.title.trim() || "khatinews.com";
  const text = request.text.trim();
  const caption = storyShareCaption(title, text, pageUrl);

  if (browserCanAttachImage()) {
    const file = await loadShareCardFile(request.slug);
    const payload: ShareData = { files: file ? [file] : [], title, text: caption };
    if (file && canShare(payload)) {
      try {
        await navigator.share(payload);
        return "shared";
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return "aborted";
      }
    }
  }

  if (!network) {
    const urlPayload: ShareData = {
      title,
      text: text && text !== title ? text : title,
      url: pageUrl,
    };
    if (canShare(urlPayload)) {
      try {
        await navigator.share(urlPayload);
        return "shared";
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return "aborted";
      }
    }
    return "failed";
  }

  openNetwork(network, buildSocialShareUrl(network, pageUrl, title, text));
  return "opened";
}
