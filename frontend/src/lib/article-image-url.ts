import { safeImageSrc } from "@/lib/safe-url";

/** Static fallback when RSS / cluster payloads omit `image_url`. */

export const STORY_IMAGE_PLACEHOLDER = "/story-placeholder.svg";

export function resolveArticleImageUrl(imageUrl?: string | null): string {
  return safeImageSrc(imageUrl, STORY_IMAGE_PLACEHOLDER);
}

export function resolveStoryLeadImageUrl(story: {
  slug: string;
  articles: { imageUrl?: string; socialPreview?: { imageUrl?: string } }[];
}): string {
  for (const article of story.articles) {
    const candidates = [article.imageUrl, article.socialPreview?.imageUrl];
    for (const candidate of candidates) {
      const safe = safeImageSrc(candidate, STORY_IMAGE_PLACEHOLDER);
      if (safe !== STORY_IMAGE_PLACEHOLDER) return safe;
    }
  }
  return STORY_IMAGE_PLACEHOLDER;
}
