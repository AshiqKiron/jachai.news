import { STORY_IMAGE_PLACEHOLDER } from "@/lib/article-image-url";
import { getStoryBySlug, type Story } from "@/lib/demo-data";
import {
  containsMixedScriptGlued,
  hasBengaliScript,
  normalizeMixedScriptHeadline,
} from "@/lib/mixed-script-text";
import { safeHttpUrl, safeImageHttpUrl, safeImageSrc } from "@/lib/safe-url";

/** Repair client-side story text (localStorage / demo seed) before render. */
export function hydrateClientStory(story: Story): Story {
  const demo = getStoryBySlug(story.slug);
  let titleBn = normalizeMixedScriptHeadline(story.titleBn);

  if (containsMixedScriptGlued(titleBn) && demo?.titleBn) {
    titleBn = demo.titleBn;
  } else if (demo?.titleBn && hasBengaliScript(demo.titleBn) && !hasBengaliScript(titleBn)) {
    titleBn = demo.titleBn;
  }

  const summaryBn = story.summaryBn
    ? normalizeMixedScriptHeadline(story.summaryBn)
    : story.summaryBn;

  return {
    ...story,
    titleBn,
    summaryBn,
    articles: story.articles.map((article) => {
      const social = article.socialPreview;
      return {
        ...article,
        url: safeHttpUrl(article.url) ?? "",
        imageUrl: article.imageUrl
          ? safeImageSrc(article.imageUrl, STORY_IMAGE_PLACEHOLDER)
          : article.imageUrl,
        ownerUrl: safeHttpUrl(article.ownerUrl) ?? undefined,
        parentUrl: safeHttpUrl(article.parentUrl) ?? undefined,
        socialPreview: social
          ? { ...social, imageUrl: safeImageHttpUrl(social.imageUrl) ?? undefined }
          : social,
      };
    }),
  };
}

export function hydrateClientStories(stories: Story[]): Story[] {
  return stories.map(hydrateClientStory);
}
