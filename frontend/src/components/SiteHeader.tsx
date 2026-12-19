"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { AuthNav } from "@/components/auth/AuthNav";
import { HeaderBanglaDate } from "@/components/HeaderBanglaDate";
import { ThemeToggle } from "@/components/ThemeToggle";
import { adminSurfacePath, isAdminAppSurface } from "@/lib/admin-host";

const PUBLIC_NAV = [
  { href: "/browse", label: "Browse" },
  { href: "/blindspot", label: "Blindspot" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const host = typeof window !== "undefined" ? window.location.hostname : undefined;
  const admin = isAdminAppSurface(pathname, host);

  if (admin) {
    return (
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-ink-900/95 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-neutral-700 dark:bg-ink-900/90">
        <div className="site-shell flex items-center justify-between gap-3 py-3 sm:py-4">
          <Link
            href={adminSurfacePath("", host)}
            className="font-display text-lg tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-xl"
          >
            khatinews<span className="text-accent">.</span>com
            <span className="ml-2 text-sm font-normal text-zinc-500">Admin</span>
          </Link>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <ThemeToggle />
            <AuthNav />
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)]">
      <div className="site-utility-bar">
        <div className="site-shell flex items-center justify-between gap-4 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              href="/"
              className="shrink-0 font-display tracking-tight text-white/95 transition-colors hover:text-white"
            >
              khatinews<span className="text-white/80">.</span>com
            </Link>
            <p className="hidden min-w-0 truncate opacity-90 sm:block">
              একই খবর, বিভিন্ন কণ্ঠ — বাংলাদেশের সংবাদমাধ্যম এক জায়গায়
            </p>
          </div>
          <HeaderBanglaDate className="shrink-0 opacity-85" inheritFont />
        </div>
      </div>

      <div className="border-b border-zinc-200 bg-ink-900/95 backdrop-blur dark:border-neutral-700 dark:bg-ink-900/90">
        <div className="site-shell relative flex flex-col items-center gap-3 py-4 sm:py-5">
          <div className="absolute right-0 top-1/2 flex -translate-y-1/2 items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <AuthNav />
          </div>
          <Link
            href="/"
            className="relative z-10 text-center transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            <span className="font-display text-2xl tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              khatinews<span className="text-accent">.</span>com
            </span>
          </Link>
          <p className="font-ui max-w-md text-center text-xs leading-normal text-zinc-600 sm:text-sm dark:text-zinc-400">
            See every side of the story in one place.
          </p>
        </div>

        <nav
          className="site-shell hidden border-t border-zinc-200 sm:block dark:border-neutral-700"
          aria-label="Primary"
        >
          <ul className="flex flex-wrap items-center justify-center gap-1 py-2">
            {PUBLIC_NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href} className="flex items-center">
                  <Link
                    href={item.href}
                    className={`editorial-nav-link px-3 py-1.5 ${active ? "editorial-nav-link-active" : ""}`}
                  >
                    <span className="text-[11px] uppercase tracking-wide">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}