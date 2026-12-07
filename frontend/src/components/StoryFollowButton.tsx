"use client";

import type { MouseEvent } from "react";

type Props = {
  slug: string;
  titleBn: string;
  isPro: boolean;
  proKnown: boolean;
  followed: boolean;
  onToggleFollow: (slug: string) => void;
  compact?: boolean;
};

export function StoryFollowButton({
  slug,
  titleBn,
  isPro,
  proKnown,
  followed,
  onToggleFollow,
  compact,
}: Props) {
  const labelEn = followed ? "Following topic" : "Follow topic";
  const labelBn = followed ? "ফলো করা" : "ফলো টপিক";

  if (!proKnown || !isPro) return null;

  function handleClick(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    onToggleFollow(slug);
  }

  const sizeClass = compact
    ? "px-3 py-1.5 text-xs"
    : "px-3.5 py-2 text-sm";

  return (
    <button
      type="button"
      onClick={handleClick}
      title={followed ? `Unfollow topic: ${titleBn}` : `Follow topic for updates: ${titleBn}`}
      aria-pressed={followed}
      className={`relative z-20 shrink-0 rounded-full border font-medium font-bengali leading-snug transition ${sizeClass} ${
        followed
          ? "border-accent/40 bg-accent/15 text-accent dark:border-white/30 dark:bg-white/10 dark:text-neutral-50"
          : "border-zinc-800/80 bg-ink-900/70 text-zinc-100 shadow-sm shadow-black/10 hover:border-zinc-600 hover:bg-ink-900/90 hover:text-zinc-50 dark:border-neutral-600 dark:bg-neutral-800 dark:text-neutral-50 dark:shadow-black/30 dark:hover:border-neutral-400 dark:hover:bg-neutral-700"
      }`}
    >
      <span className="sr-only">{labelEn}</span>
      <span aria-hidden className="whitespace-nowrap">
        {labelBn}
      </span>
    </button>
  );
}
