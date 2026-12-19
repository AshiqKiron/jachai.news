import type { Metadata } from "next";
import Link from "next/link";

import { StoryDetailPanel } from "@/components/StoryDetailPanel";
import { DEMO_STORIES, getStoryBySlug } from "@/lib/demo-data";
import { decodeRouteSlug } from "@/lib/route-slug";
import { applySourceDerivedSummaries } from "@/lib/source-digest";
import { buildStoryShareOpenGraph } from "@/lib/story-share";
import { resolveStoryBySlug } from "@/lib/stories";

export const revalidate = 60;

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = decodeRouteSlug((await params).slug);
  const resolved = await resolveStoryBySlug(slug);
  if (!resolved) {
    return { title: "Story not found · khatinews.com" };
  }

  const story = applySourceDerivedSummaries(resolved.story);
  const og = buildStoryShareOpenGraph(story, slug);

  return {
    title: `${og.title} · khatinews.com`,
    description: og.description,
    openGraph: {
      type: "article",
      url: og.pageUrl,
      title: og.title,
      description: og.description,
      siteName: "khatinews.com",
    },
    twitter: {
      card: "summary_large_image",
      title: og.title,
      description: og.description,
    },
  };
}

export async function generateStaticParams() {
  return DEMO_STORIES.map((story) => ({ slug: story.slug }));
}

export default async function StoryPage({ params }: Props) {
  const slug = decodeRouteSlug((await params).slug);
  const demoSeed = getStoryBySlug(slug);
  const initialStory = demoSeed ? applySourceDerivedSummaries(demoSeed) : null;

  return (
    <div className="space-y-8 pb-8">
      <Link
        href="/"
        className="editorial-kicker inline-flex items-center gap-1.5 text-zinc-600 hover:text-accent dark:text-zinc-400"
      >
        <span aria-hidden>←</span>
        <span className="font-bengali normal-case tracking-normal">প্রধান খবর</span>
        <span>· Top stories</span>
      </Link>
      <StoryDetailPanel key={slug} slug={slug} initialStory={initialStory} />
    </div>
  );
}
