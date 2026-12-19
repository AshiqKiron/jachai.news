type Props = {
  bullets: string[];
  className?: string;
};

export function AntiClickbaitSummaryPanel({ bullets, className = "" }: Props) {
  if (bullets.length === 0) return null;

  return (
    <div
      className={`editorial-card border-l-4 border-l-accent/80 px-4 py-3.5 ${className}`}
      aria-live="polite"
    >
      <p className="editorial-kicker">
        <span className="font-bengali normal-case">মূল পয়েন্ট</span>
        <span> · Key points from sources</span>
      </p>
      <ul className="mt-3 list-disc space-y-2 pl-4 marker:text-accent/70">
        {bullets.map((text) => (
          <li
            key={text.slice(0, 48)}
            className="font-bengali text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
          >
            {text}
          </li>
        ))}
      </ul>
    </div>
  );
}
