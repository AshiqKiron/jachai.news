export default function StoryLoading() {
  return (
    <div className="animate-pulse space-y-6 pb-8">
      <div className="h-4 w-40 rounded bg-zinc-800/80" />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-10">
        <div className="space-y-8">
          <header className="space-y-4">
            <div className="aspect-[16/9] w-full rounded-md bg-zinc-800/70" />
            <div className="h-3 w-40 rounded bg-zinc-800" />
            <div className="h-10 w-full max-w-2xl rounded bg-zinc-800" />
            <div className="h-6 w-3/4 max-w-xl rounded bg-zinc-800/80" />
            <div className="h-16 w-full rounded bg-zinc-800/60" />
          </header>
          <div className="h-12 rounded-lg bg-zinc-800/40" />
          <div className="h-64 rounded-lg bg-zinc-800/30" />
        </div>
        <aside className="hidden space-y-4 lg:block">
          <div className="h-48 rounded-lg bg-zinc-800/40" />
          <div className="h-56 rounded-lg bg-zinc-800/35" />
        </aside>
      </div>
    </div>
  );
}