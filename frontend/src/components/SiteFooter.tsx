"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isAdminAppSurface } from "@/lib/admin-host";

const SOCIAL = [
  { href: "https://facebook.com", label: "Facebook" },
  { href: "https://x.com", label: "X" },
] as const;

export function SiteFooter() {
  const pathname = usePathname();
  const host = typeof window !== "undefined" ? window.location.hostname : undefined;
  if (isAdminAppSurface(pathname, host)) {
    return null;
  }

  const year = new Date().getFullYear();

  return (
    <footer className="mt-16 border-t border-zinc-200 pt-10 pb-8 dark:border-neutral-700">
      <div className="site-shell flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Link href="/" className="font-display text-lg tracking-tight text-zinc-900 dark:text-zinc-50">
            khatinews<span className="text-accent">.</span>com
          </Link>
          <p className="max-w-sm text-sm text-zinc-600 dark:text-zinc-400">
            Bangladesh multi-source news — একই খবর, বিভিন্ন কণ্ঠ।
          </p>
        </div>
        <nav
          className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-600 dark:text-zinc-400"
          aria-label="Footer"
        >
          <Link href="/about">About</Link>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/browse">Browse</Link>
          <Link href="/blindspot">Blindspot</Link>
          <Link href="/pro">Pro</Link>
        </nav>
      </div>
      <div className="site-shell mt-8 flex flex-col gap-4 border-t border-zinc-200 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between dark:border-neutral-700 dark:text-zinc-400">
        <p>© {year} khatinews.com</p>
        <ul className="flex gap-4">
          {SOCIAL.map((item) => (
            <li key={item.label}>
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-accent"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}