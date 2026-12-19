"use client";

import { useState } from "react";

import type { Story } from "@/lib/demo-data";
import {
  coverageSegmentsForStory,
  formatCoveragePercent,
} from "@/lib/story-coverage-segments";

type Props = {
  story: Story;
  compact?: boolean;
};

const HOVER_CONTEXT_BN = "এই সংবাদ";

export function CoverageBar({ story, compact }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const total = story.articles.length || 1;
  const segments = coverageSegmentsForStory(story);

  if (segments.length === 0) {
    return null;
  }

  const activeSegment = segments.find((segment) => segment.id === active) ?? null;

  return (
    <div className="relative">
      {activeSegment ? (
        <div
          className="pointer-events-none absolute bottom-full left-0 right-0 z-50 mb-2 flex justify-center"
          role="tooltip"
        >
          <div className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-center shadow-xl shadow-black/15 dark:border-neutral-600 dark:bg-neutral-950 dark:shadow-black/50">
            <p className="font-bengali text-[11px] font-medium leading-snug text-zinc-700 dark:text-zinc-300">
              {HOVER_CONTEXT_BN}
            </p>
            <p className="mt-1 text-[11px] font-medium leading-snug text-zinc-900 dark:text-zinc-50">
              {activeSegment.labelBn}
            </p>
            <p className="text-[10px] text-zinc-600 dark:text-zinc-400">{activeSegment.labelEn}</p>
            <p className="mt-1 text-xs font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
              {formatCoveragePercent(activeSegment.count, total)}
              <span className="font-normal text-zinc-600 dark:text-zinc-400">
                {" "}
                · {activeSegment.count} {activeSegment.count === 1 ? "source" : "sources"}
              </span>
            </p>
          </div>
        </div>
      ) : null}

      <div
        className="flex w-full overflow-hidden rounded-md bg-zinc-200 dark:bg-zinc-800/80"
        onMouseLeave={() => setActive(null)}
      >
        {segments.map((segment) => {
          const isActive = active === segment.id;
          return (
            <button
              key={segment.id}
              type="button"
              className={`flex ${compact ? "min-h-8" : "min-h-9"} min-w-[2.5rem] shrink-0 items-center justify-center border-0 px-2 py-1.5 transition-opacity ${
                isActive ? "opacity-100 ring-2 ring-inset ring-white/40" : "opacity-95 hover:opacity-100"
              }`}
              style={{ width: `${segment.width}%`, backgroundColor: segment.fill }}
              title={segment.tooltip}
              aria-label={segment.tooltip}
              onMouseEnter={() => setActive(segment.id)}
              onFocus={() => setActive(segment.id)}
              onBlur={() => setActive(null)}
            >
              <span
                className={`max-w-full truncate text-center font-normal leading-snug tabular-nums font-bengali ${
                  compact ? "text-[11px]" : "text-xs"
                }`}
                style={{ color: segment.textColor }}
              >
                {segment.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}