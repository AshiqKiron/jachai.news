import Link from "next/link";

import { ArticleImage } from "@/components/ArticleImage";
import { resolveStoryLeadImageUrl } from "@/lib/article-image-url";
import type { Story } from "@/lib/demo-data";
import { topicMetaForStory } from "@/lib/story-topics";
import { topicPillClass } from "@/lib/topic-pill-styles";

type Props = {
  featured: Story;
  trending: Story[];
};

function homeCardSummary(story: Story): string {
  if (story.summaryBullets?.length) {
    return story.summaryBullets[0] ?? story.summaryBn;
  }
  return story.summaryBn;
}

export function HomeFeaturedBlock({ featured, trending }: Props) {
  const leadImage = resolveStoryLeadImageUrl(featured);
  const topic = topicMetaForStory(featured);
  const sourceCount = featured.articles.length;

  return (
    <section className="section-band editorial-rule-b -mt-2 mb-10">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-10 xl:gap-12">
        <article className="min-w-0">
          <Link href={`/story/${featured.slug}`} className="group block">
            <ArticleImage
              src={leadImage}
              alt=""
              className="aspect-[16/10] w-full rounded-md object-cover transition group-hover:opacity-[0.97] sm:aspect-[16/9]"
            />
          </Link>
          <div className="mt-4 space-y-2">
            <p className="font-bengali text-xs text-zinc-600 dark:text-zinc-400">
              <span
                className={`topic-pill topic-pill-inline topic-pill-subdued ${topicPillClass(topic.id)}`}
              >
                {topic.labelBn}
              </span>
              <span className="ml-2 text-zinc-500">
                · {sourceCount} উৎস · {topic.labelEn}
              </span>
            </p>
            <h2 className="story-title-bn page-title-lg leading-tight">
              <Link
                href={`/story/${featured.slug}`}
                className="text-inherit no-underline hover:text-accent dark:hover:text-inherit"
              >
                {featured.titleBn}
              </Link>
            </h2>
            <p className="font-bengali text-base leading-relaxed text-zinc-600 line-clamp-3 dark:text-zinc-300">
              {homeCardSummary(featured)}
            </p>
          </div>
        </article>

        <aside className="min-w-0 lg:border-l lg:border-zinc-200 lg:pl-8 dark:lg:border-neutral-700">
          <h3 className="editorial-kicker">
            Trending · <span className="font-bengali normal-case">আলোচিত</span>
          </h3>
          <ol className="mt-4 space-y-0 divide-y divide-zinc-200 dark:divide-neutral-700">
            {trending.map((story, index) => (
              <li key={story.slug} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <span
                  className="font-display tabular-nums text-2xl leading-none text-zinc-300 dark:text-zinc-600"
                  aria-hidden
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h4 className="story-title-bn text-sm leading-snug sm:text-base">
                    <Link
                      href={`/story/${story.slug}`}
                      className="text-inherit no-underline hover:text-accent dark:hover:text-inherit"
                    >
                      {story.titleBn}
                    </Link>
                  </h4>
                  <p className="mt-1 font-bengali text-xs text-zinc-500">
                    {story.articles.length} উৎস · {topicMetaForStory(story).labelBn}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </section>
  );
}