import type { Story } from "@/lib/demo-data";
import { STORY_IMAGE_PLACEHOLDER } from "@/lib/article-image-url";
import { hasBengaliScript } from "@/lib/mixed-script-text";
import { encodeRouteSlug } from "@/lib/route-slug";
import { safeHttpUrl } from "@/lib/safe-url";
import { walkbackForStory } from "@/lib/walkback-line";

const DEFAULT_GITHUB_ISSUES_NEW =
  "https://github.com/AshiqKiron/jachai.news/issues/new";

const DEFAULT_SHARE_DESCRIPTION =
  "Compare Bangladeshi headlines across outlets. Bias signals, blindspots, and rumor flags — khatinews.com.";

/** Branded static fallback when a story has no RSS lead image (also used in dynamic OG art). */
export const OG_SHARE_DEFAULT_PATH = "/og-share-default.svg";

export function storyPath(slug: string): string {
  return `/story/${encodeRouteSlug(slug)}`;
}

export function resolvePublicSiteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (configured) return configured;
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

export function buildStoryShareUrl(slug: string, origin?: string): string {
  const base = (origin ?? resolvePublicSiteOrigin()).replace(/\/$/, "");
  const path = storyPath(slug);
  return base ? `${base}${path}` : path;
}

export function resolveMetadataBaseOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (configured) return configured;
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/$/, "")}`;
  }
  return "http://localhost:3000";
}

export function toAbsoluteShareUrl(pathOrUrl: string, origin?: string): string {
  const trimmed = pathOrUrl.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  const base = (origin ?? resolveMetadataBaseOrigin()).replace(/\/$/, "");
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${base}${path}`;
}

/** First HTTPS lead image from cluster articles, if any. */
export function pickStoryShareLeadImage(story: Story): string | null {
  for (const article of story.articles) {
    const trimmed = article.imageUrl?.trim();
    if (!trimmed || trimmed === STORY_IMAGE_PLACEHOLDER) continue;
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      return trimmed;
    }
  }
  return null;
}

export function buildStoryShareTitle(story: Story): string {
  const bn = story.titleBn?.trim();
  const en = story.title?.trim();
  if (bn && hasBengaliScript(bn)) return bn;
  return en || bn || "khatinews.com story";
}

export function buildStoryShareDescription(story: Story): string {
  const walkback = walkbackForStory(story);
  if (walkback?.sentence.trim()) {
    return walkback.sentence.trim().slice(0, 280);
  }

  const bullets = story.summaryBullets?.map((b) => b.trim()).filter(Boolean);
  if (bullets && bullets.length > 0) {
    return bullets.slice(0, 2).join(" · ").slice(0, 280);
  }

  const summary = story.summary?.trim() || story.summaryBn?.trim();
  if (summary) return summary.slice(0, 280);

  for (const article of story.articles) {
    const excerpt = article.excerpt?.trim();
    if (excerpt) return excerpt.slice(0, 280);
  }

  return DEFAULT_SHARE_DESCRIPTION;
}

export type StoryShareOpenGraph = {
  title: string;
  description: string;
  pageUrl: string;
  /**
   * Kept null so crawlers use the square reveal card from `opengraph-image.tsx`
   * (the count, or the khatinews mark). Pro names stay off this public image.
   */
  imageUrl: string | null;
};

export function buildStoryShareOpenGraph(story: Story, slug: string): StoryShareOpenGraph {
  const origin = resolveMetadataBaseOrigin();
  return {
    title: buildStoryShareTitle(story),
    description: buildStoryShareDescription(story),
    pageUrl: buildStoryShareUrl(slug, origin),
    imageUrl: null,
  };
}

export type SocialShareNetwork =
  | "facebook"
  | "x"
  | "whatsapp"
  | "linkedin"
  | "telegram"
  | "reddit"
  | "email";

export function buildSocialShareUrl(
  network: SocialShareNetwork,
  pageUrl: string,
  title: string,
  body = "",
): string {
  const headline = title.trim();
  const extra = body.trim();
  const caption = extra && extra !== headline ? `${headline}\n${extra}` : headline;
  const u = encodeURIComponent(pageUrl);
  const t = encodeURIComponent(caption);
  const subject = encodeURIComponent(headline);
  const xText = caption.length > 240 ? `${caption.slice(0, 237).trim()}...` : caption;

  switch (network) {
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
    case "x":
      return `https://twitter.com/intent/tweet?url=${u}&text=${encodeURIComponent(xText)}`;
    case "whatsapp":
      return `https://wa.me/?text=${encodeURIComponent(`${caption}\n${pageUrl}`)}`;
    case "linkedin":
      return `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
    case "telegram":
      return `https://t.me/share/url?url=${u}&text=${t}`;
    case "reddit":
      return `https://www.reddit.com/submit?url=${u}&title=${subject}`;
    case "email":
      return `mailto:?subject=${subject}&body=${encodeURIComponent(
        `${extra && extra !== headline ? `${extra}\n\n` : ""}${pageUrl}`,
      )}`;
  }
}

export function buildStoryEmbedSnippet(pageUrl: string): string {
  return `<iframe src="${pageUrl}" width="600" height="400" style="border:0;" loading="lazy" title="khatinews.com story"></iframe>`;
}

export function buildStoryReportIssueHref(slug: string, title: string, pageUrl: string): string {
  const override = safeHttpUrl(process.env.NEXT_PUBLIC_REPORT_ISSUES_URL);
  if (override) {
    const sep = override.includes("?") ? "&" : "?";
    return `${override}${sep}story=${encodeRouteSlug(slug)}`;
  }

  const email = process.env.NEXT_PUBLIC_REPORT_ISSUES_EMAIL?.trim();
  const subject = encodeURIComponent(`khatinews.com story report: ${title}`);
  const body = encodeURIComponent(
    `Please describe the issue (wrong cluster, broken link, offensive content, etc.):\n\nStory: ${title}\nURL: ${pageUrl}\n`,
  );

  if (email) {
    return `mailto:${email}?subject=${subject}&body=${body}`;
  }

  const issueTitle = encodeURIComponent(`Story: ${title}`);
  const issueBody = encodeURIComponent(
    `**Story URL:** ${pageUrl}\n\n**What is wrong?**\n\n`,
  );
  return `${DEFAULT_GITHUB_ISSUES_NEW}?title=${issueTitle}&body=${issueBody}`;
}

const SHARE_NETWORK_COPY: Record<SocialShareNetwork, { labelEn: string; labelBn: string }> = {
  facebook: { labelEn: "Share on Facebook", labelBn: "ফেসবুকে শেয়ার" },
  x: { labelEn: "Share on X", labelBn: "X-এ শেয়ার" },
  whatsapp: { labelEn: "Share on WhatsApp", labelBn: "হোয়াটসঅ্যাপে শেয়ার" },
  linkedin: { labelEn: "Share on LinkedIn", labelBn: "লিংকডইনে শেয়ার" },
  telegram: { labelEn: "Share on Telegram", labelBn: "টেলিগ্রামে শেয়ার" },
  reddit: { labelEn: "Share on Reddit", labelBn: "রেডডিটে শেয়ার" },
  email: { labelEn: "Share by email", labelBn: "ইমেইলে শেয়ার" },
};

function shareNetwork(id: SocialShareNetwork): {
  id: SocialShareNetwork;
  labelEn: string;
  labelBn: string;
} {
  return { id, ...SHARE_NETWORK_COPY[id] };
}

export const SOCIAL_SHARE_NETWORKS = [
  shareNetwork("facebook"),
  shareNetwork("x"),
  shareNetwork("whatsapp"),
  shareNetwork("linkedin"),
  shareNetwork("telegram"),
];

/** Story detail toolbar (Ground News–style primary share row). */
export const STORY_DETAIL_SHARE_NETWORKS = [
  shareNetwork("whatsapp"),
  shareNetwork("facebook"),
  shareNetwork("x"),
  shareNetwork("linkedin"),
  shareNetwork("reddit"),
  shareNetwork("email"),
];
