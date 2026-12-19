"use client";

import { banglaHeaderDateTimeIso, formatBanglaHeaderDate } from "@/lib/bangla-date";

const defaultClassName =
  "block truncate font-bengali text-[11px] leading-snug text-zinc-500 sm:text-xs dark:text-zinc-400";

export function HeaderBanglaDate({
  className,
  inheritFont = false,
}: {
  className?: string;
  inheritFont?: boolean;
}) {
  const now = new Date();

  const customClassName = inheritFont
    ? `block leading-normal font-inherit ${className ?? ""}`
    : `block font-bengali leading-snug ${className ?? ""}`;

  return (
    <time
      dateTime={banglaHeaderDateTimeIso(now)}
      suppressHydrationWarning
      className={className || inheritFont ? customClassName.trim() : defaultClassName}
    >
      {formatBanglaHeaderDate(now)}
    </time>
  );
}
