const ROWS = ["w-3/5", "w-2/5"] as const;

export function HistorySkeletonRows() {
  return (
    <div aria-hidden="true" className="flex flex-col">
      {ROWS.map((body) => (
        <div className="flex gap-2.5 px-6 py-1.5" key={body}>
          <span className="skeleton-block size-9 shrink-0 rounded-md" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1">
            <span className="flex h-4 items-center gap-2">
              <span className="skeleton-block h-3 w-24 rounded-sm" />
              <span className="skeleton-block h-3 w-12 rounded-sm" />
            </span>
            <span className={`skeleton-block h-3 rounded-sm ${body}`} />
          </span>
        </div>
      ))}
    </div>
  );
}
