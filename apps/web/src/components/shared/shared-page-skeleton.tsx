export function SharedPageSkeleton() {
  return (
    <main
      aria-busy
      className="flex h-svh min-h-0 flex-col bg-panel"
      data-design="shared-page"
    >
      <header className="flex h-13 shrink-0 items-center gap-2 border-border border-b px-6">
        <span className="skeleton-block size-5 rounded-[5px]" />
        <span className="skeleton-block h-3 w-40 rounded-sm" />
      </header>
    </main>
  );
}
