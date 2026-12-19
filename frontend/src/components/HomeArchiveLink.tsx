import Link from "next/link";

/**
 * Browse CTA on home — news archive is open to all users; Pro gates analytics only.
 */
export function HomeArchiveLink() {
  return (
    <Link
      href="/browse"
      className="font-bengali text-sm text-zinc-600 hover:text-accent dark:text-zinc-400"
    >
      সব খবর দেখুন · Browse all
    </Link>
  );
}

export function HomeStoriesSectionTitle() {
  return (
    <h2 className="editorial-kicker">
      All stories · <span className="font-bengali normal-case">সব খবর</span>
    </h2>
  );
}
