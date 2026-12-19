import type { Metadata } from "next";
import Link from "next/link";

import {
  formatPlanPrice,
  formatPlanPriceSuffix,
  SUBSCRIPTION_PLANS,
} from "@/lib/subscription-plans";

const monthlyPlan = SUBSCRIPTION_PLANS.find((p) => p.id === "monthly")!;
const yearlyPlan = SUBSCRIPTION_PLANS.find((p) => p.id === "yearly")!;
const dayPassPlan = SUBSCRIPTION_PLANS.find((p) => p.id === "day")!;

export const metadata: Metadata = {
  title: "About us — khatinews.com",
  description:
    "The team and principles behind khatinews.com — Bangladesh multi-source news with headline clash, bias signals, blindspots, and claim verification.",
  openGraph: {
    title: "About khatinews | Ground News for Bangladesh",
    description:
      "We cluster the same story across BD outlets so readers can compare framing instead of trusting a single headline.",
  },
};

const beliefs = [
  {
    n: "01",
    title: "Side by side, not a single side",
    body: "The same event gets different headlines. We put those framings next to each other so you can see lean and gaps — not pick a winner for you.",
  },
  {
    n: "02",
    title: "Headlines stay as published",
    body: "The story title turns Bangla when a Bangla headline exists in the cluster. Each outlet’s line stays in the language it was published. We do not translate every paper for you.",
  },
  {
    n: "03",
    title: "Signals over outrage",
    body: "Blindspots, rumor flags, walk-back lines, and quick RSS summaries come from real feed text and simple rules — not a hype engine dressed as AI news.",
  },
] as const;

const values = [
  {
    title: "Browse stays open",
    body: "Clustered stories, anti-clickbait bullets, bias and blindspot feeds, and AI-assisted claim verification are free for everyone.",
  },
  {
    title: "RSS-first, not a publisher",
    body: "We read public feeds from outlets you already know — Prothom Alo, The Daily Star, BBC Bangla, and more — and group what covers the same story.",
  },
  {
    title: "Long-term literacy",
    body: "We ship fewer surfaces, done well: ownership context, partiality when a perspective bucket is empty, and share cards that surface buried walk-backs.",
  },
] as const;

const team = [
  {
    role: "Builder",
    name: "Ashiquzzaman Kiron",
    bio: "Leads product and engineering. Built khatinews to make multi-source Bangladesh coverage readable in one feed.",
    href: "https://github.com/AshiqKiron",
    hrefLabel: "GitHub",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="space-y-16 pb-8 sm:space-y-20">
      <section className="mx-auto max-w-3xl rounded-3xl border border-zinc-200 bg-zinc-100/80 px-6 py-12 text-center sm:px-10 sm:py-14 dark:border-zinc-800 dark:bg-zinc-900/50">
        <p className="inline-flex rounded-full border border-zinc-200 bg-white px-4 py-1 text-sm font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100">
          About
        </p>
        <h1 className="page-hero-title mx-auto mt-6 max-w-2xl text-3xl sm:text-4xl md:text-[2.65rem] md:leading-[1.15]">
          We started khatinews because one headline is never the whole story.
        </h1>
        <p className="mx-auto mt-5 max-w-xl font-bengali text-lg leading-relaxed text-zinc-700 dark:text-zinc-300">
          একটা শিরোনাম পড়ে মনে হয় সব জানা — কিন্তু অন্য পত্রিকায় একই খবর ভিন্নভাবে বসে। আমরা সেই
          কণ্ঠগুলো এক জায়গায় এনেছি।
        </p>
        <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          Readers were bouncing between tabs and feeds while outrage traveled faster than context. We
          built an installable PWA that clusters coverage, surfaces who is quiet on a story, and
          highlights when papers bury the walk-back line.
        </p>
      </section>

      <section className="mx-auto max-w-3xl space-y-8">
        <div className="text-center">
          <h2 className="font-display text-2xl text-zinc-900 dark:text-zinc-50">Who builds this</h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Independent product focused on Bangladesh — not another republisher.
          </p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {team.map((person) => (
            <li
              key={person.name}
              className="rounded-2xl border border-zinc-200 bg-ink-900/5 p-6 dark:border-zinc-800 dark:bg-ink-900/40 sm:col-span-2 sm:mx-auto sm:max-w-md"
            >
              <div
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent/15 font-display text-lg text-accent"
                aria-hidden
              >
                {person.name
                  .split(" ")
                  .map((part) => part[0])
                  .join("")
                  .slice(0, 2)}
              </div>
              <p className="mt-4 text-xs font-medium uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
                {person.role}
              </p>
              <p className="mt-1 font-display text-xl text-zinc-900 dark:text-zinc-50">{person.name}</p>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{person.bio}</p>
              <a
                href={person.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-block text-sm font-medium text-accent hover:underline"
              >
                {person.hrefLabel}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-3xl space-y-10">
        <h2 className="text-center font-display text-2xl text-zinc-900 dark:text-zinc-50">
          What we believe
        </h2>
        <ol className="space-y-6">
          {beliefs.map((item) => (
            <li
              key={item.n}
              className="grid gap-4 border-t border-zinc-200 pt-6 sm:grid-cols-[4rem_1fr] dark:border-zinc-800"
            >
              <span
                className="font-display text-sm tabular-nums text-zinc-400 dark:text-zinc-500"
                aria-hidden
              >
                {item.n}
              </span>
              <div className="space-y-2">
                <h3 className="font-display text-lg text-zinc-900 dark:text-zinc-50">{item.title}</h3>
                <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{item.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <ul className="card-grid">
          {values.map((item) => (
            <li
              key={item.title}
              className="rounded-xl border border-zinc-200 bg-ink-900/5 p-5 dark:border-zinc-800 dark:bg-ink-900/40"
            >
              <h3 className="font-display text-base text-zinc-900 dark:text-zinc-50">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{item.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-3xl rounded-3xl border border-zinc-200 bg-zinc-100/80 px-6 py-10 text-center sm:px-10 dark:border-zinc-800 dark:bg-zinc-900/50">
        <h2 className="font-display text-2xl text-zinc-900 dark:text-zinc-50">
          Read the feed today.
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
          Open clustered stories free. Pro adds follow, deeper reveals, and your bias dashboard — see{" "}
          <Link href="/how-it-works" className="text-accent hover:underline">
            how it works
          </Link>
          .
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-950">
            <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Free</p>
            <p className="mt-1 font-display text-xl text-zinc-900 dark:text-zinc-50">৳0</p>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">Clusters, blindspot, verify</p>
            <Link
              href="/"
              className="mt-4 inline-block w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white dark:text-black"
            >
              Home feed
            </Link>
          </div>
          <div className="rounded-xl border border-accent/40 bg-white p-4 dark:bg-zinc-950">
            <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Pro</p>
            <p className="mt-1 font-display text-xl text-zinc-900 dark:text-zinc-50">
              {formatPlanPrice(monthlyPlan.amountBdt)}
              <span className="text-sm font-normal text-zinc-500">
                {formatPlanPriceSuffix(monthlyPlan.interval)}
              </span>
            </p>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">Follow, vault, first headline</p>
            <Link
              href="/pro"
              className="mt-4 inline-block w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-900 transition-colors hover:border-accent/40 dark:border-zinc-700 dark:text-zinc-50"
            >
              Compare plans
            </Link>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-700 dark:bg-zinc-950">
            <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">Day pass</p>
            <p className="mt-1 font-display text-xl text-zinc-900 dark:text-zinc-50">
              {formatPlanPrice(dayPassPlan.amountBdt)}
              <span className="text-sm font-normal text-zinc-500">
                {formatPlanPriceSuffix(dayPassPlan.interval)}
              </span>
            </p>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">Full Pro for 24 hours</p>
            <Link
              href="/pro"
              className="mt-4 inline-block w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-900 transition-colors hover:border-accent/40 dark:border-zinc-700 dark:text-zinc-50"
            >
              View on Plans
            </Link>
          </div>
        </div>
        <p className="mt-6 text-xs text-zinc-500 dark:text-zinc-400">
          Yearly Pro {formatPlanPrice(yearlyPlan.amountBdt)}
          {formatPlanPriceSuffix(yearlyPlan.interval)} — details on{" "}
          <Link href="/pro" className="text-accent hover:underline">
            Plans
          </Link>
          .
        </p>
      </section>
    </div>
  );
}