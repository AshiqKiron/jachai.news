import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How it works — khatinews.com",
  description:
    "How khatinews.com ingests RSS, clusters the same Bangladesh story across outlets, and surfaces bias, blindspots, and partiality.",
};

const steps = [
  {
    n: "1",
    title: "Collect headlines",
    body: "We pull public RSS feeds from seeded Bangladesh outlets (plus admin-added custom feeds). Each article keeps the outlet’s own headline and excerpt — Bangla or English as published.",
  },
  {
    n: "2",
    title: "Cluster the same story",
    body: "Recent articles within ~72 hours merge when titles overlap or share a place/topic across languages. The cluster title prefers a Bangla headline when one exists; English-only stories stay English.",
  },
  {
    n: "3",
    title: "Add trust signals",
    body: "Perspective lean (establishment, opposition, neutral, international), rumor regex hits, topic tags, and ownership metadata feed coverage bars, blindspot detection, and partiality banners on story pages.",
  },
  {
    n: "4",
    title: "Summarize without hype",
    body: "Quick summary bullets strip sensational phrasing and pull neutral lines from RSS excerpts — not generative AI — so you see multiple framings side by side.",
  },
] as const;

const featureLinks = [
  { href: "/blindspot", label: "Blindspot feed", hint: "Stories where one press side is missing" },
  { href: "/browse", label: "Browse", hint: "Paginated clusters and latest headlines" },
] as const;

export default function HowItWorksPage() {
  return (
    <div className="space-y-10 pb-4">
      <header className="max-w-2xl space-y-4">
        <p className="text-sm uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">How it works</p>
        <h1 className="page-title-lg font-bengali leading-tight">কীভাবে কাজ করে</h1>
        <p className="font-bengali text-lg leading-relaxed text-zinc-600 dark:text-zinc-300">
          একই খবরের বিভিন্ন শিরোনাম এক জায়গায় — তারপর দেখুন কোন দিক কেঁচে আর কোথায় কেউ চুপ।
        </p>
        <p className="leading-relaxed text-zinc-400">
          khatinews.com is an installable PWA. Open a story to compare headlines in the Coverage and
          Compare tabs, read perspective breakdowns, and share a card that highlights the buried
          walk-back line when we find one.
        </p>
      </header>

      <ol className="max-w-3xl space-y-4">
        {steps.map((step) => (
          <li
            key={step.n}
            className="flex gap-4 rounded-xl border border-zinc-200 bg-ink-900/5 p-5 dark:border-zinc-800 dark:bg-ink-900/40"
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 font-display text-sm text-accent"
              aria-hidden
            >
              {step.n}
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="font-display text-lg text-zinc-900 dark:text-zinc-50">{step.title}</h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <section className="max-w-3xl space-y-4">
        <h2 className="font-display text-xl text-zinc-900 dark:text-zinc-50">Explore the tools</h2>
        <ul className="card-grid">
          {featureLinks.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="block h-full rounded-xl border border-zinc-200 bg-ink-900/5 p-5 transition-colors hover:border-accent/40 dark:border-zinc-800 dark:bg-ink-900/40"
              >
                <span className="font-medium text-zinc-900 dark:text-zinc-50">{item.label}</span>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{item.hint}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="max-w-2xl space-y-3 border-t border-zinc-200 pt-8 dark:border-zinc-800">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Media ownership lines come from our source seed and your API metadata — Pro can surface when
          multiple outlets in one cluster share an owner.{" "}
          <Link href="/about" className="text-accent hover:underline">
            About us
          </Link>{" "}
          ·{" "}
          <Link href="/browse" className="text-accent hover:underline">
            Browse all stories
          </Link>
        </p>
      </section>
    </div>
  );
}