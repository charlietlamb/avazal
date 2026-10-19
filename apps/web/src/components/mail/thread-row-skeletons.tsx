const PLACEHOLDER_ROWS = ["first", "second", "third", "fourth", "fifth"];

export function ThreadRowSkeletons() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading threads"
      data-skeleton
      role="status"
    >
      {PLACEHOLDER_ROWS.map((row) => (
        <div
          className="flex flex-col gap-[3px] px-3 py-2.5 pl-[26px]"
          key={row}
        >
          <span className="skeleton-text w-24 text-[13px] leading-4">
            Sender
          </span>
          <span className="skeleton-text w-48 text-[13px] leading-[18px]">
            Subject line
          </span>
          <span className="skeleton-text w-60 text-xs leading-4">
            Snippet of the latest message
          </span>
        </div>
      ))}
    </div>
  );
}
