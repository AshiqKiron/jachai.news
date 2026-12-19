import type { Story } from "@/lib/demo-data";
import {
  coverageSegmentsForStory,
  formatCoveragePercent,
} from "@/lib/story-coverage-segments";
import { coverageSpectrumModeForStory } from "@/lib/story-topics";

type Props = {
  story: Story;
};

export function StoryCoverageSidebarBars({ story }: Props) {
  const segments = coverageSegmentsForStory(story);
  const total = story.articles.length || 1;
  const mode = coverageSpectrumModeForStory(story);

  if (segments.length === 0) {
    return null;
  }

  const kickerEn = mode === "reporting" ? "Reporting mix" : "Perspective mix";
  const kickerBn = mode === "reporting" ? "রিপোর্টিং বিন্যাস" : "দৃষ্টিভঙ্গি";

  return (
    <section className="editorial-card p-4" aria-labelledby="story-coverage-sidebar-title">
      <h2 id="story-coverage-sidebar-title" className="editorial-kicker">
        {kickerEn} · <span className="font-bengali normal-case">{kickerBn}</span>
      </h2>
      <p className="mt-1 text-xs text-zinc-500">
        {total} উৎসের ভিত্তিতে · By source count
      </p>
      <ul className="mt-4 space-y-3">
        {segments.map((segment) => (
          <li key={segment.id}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="min-w-0 font-bengali leading-snug text-zinc-800 dark:text-zinc-200">
                {segment.labelBn}
              </span>
              <span className="shrink-0 tabular-nums font-medium text-zinc-600 dark:text-zinc-400">
                {formatCoveragePercent(segment.count, total)}
              </span>
            </div>
            <div
              className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-neutral-700"
              role="presentation"
            >
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{ width: `${segment.width}%`, backgroundColor: segment.fill }}
              />
            </div>
            <p className="mt-0.5 text-[10px] uppercase tracking-wide text-zinc-500">
              {segment.labelEn} · {segment.count} source{segment.count === 1 ? "" : "s"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}