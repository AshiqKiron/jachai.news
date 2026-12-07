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
        className="rounded-lg border border-zinc-700 bg-ink-900/40 px-4 py-2 text-sm text-zinc-200 hover:border-zinc-500 disabled:cursor-wait disabled:opacity-60"
      >
        <span className="pointer-events-none">{pending ? "Loading…" : "Load more"}</span>
      </button>
    </div>
  );
}
