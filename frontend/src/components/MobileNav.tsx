"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isAdminAppSurface } from "@/lib/admin-host";

const items = [
  { href: "/browse", label: "Browse" },
  { href: "/blindspot", label: "Blindspot" },
];

export function MobileNav() {
  const pathname = usePathname();
  const host = typeof window !== "undefined" ? window.location.hostname : undefined;
  if (isAdminAppSurface(pathname, host)) {
    return null;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-zinc-200 bg-ink-900/98 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_24px_rgb(0_0_0/0.06)] backdrop-blur dark:border-neutral-700 dark:bg-ink-950/95 dark:shadow-none lg:hidden">
      <ul className="mx-auto flex max-w-lg justify-around px-1 py-2 sm:px-2">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`flex min-w-0 flex-1 flex-col items-center px-2 py-1 text-[11px] sm:px-3 ${
                  active ? "text-accent" : "text-zinc-500"
                }`}
              >
                <span className="text-[11px] font-medium uppercase tracking-wide">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
