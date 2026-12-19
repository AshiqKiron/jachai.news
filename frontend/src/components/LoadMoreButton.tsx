type Props = {
  pending: boolean;
  onClick: () => void;
};

export function LoadMoreButton({ pending, onClick }: Props) {
  return (
    <div className="mt-6 flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="rounded-full border border-zinc-300 bg-ink-900 px-5 py-2 text-sm text-zinc-800 shadow-sm hover:border-accent/40 hover:text-accent disabled:cursor-wait disabled:opacity-60 dark:border-neutral-600 dark:text-zinc-200"
      >
        <span className="pointer-events-none">{pending ? "Loading…" : "Load more"}</span>
      </button>
    </div>
  );
}
