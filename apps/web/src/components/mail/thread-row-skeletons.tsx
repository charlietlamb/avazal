import { cn } from "@avazal/ui/lib/utils";

const PLACEHOLDER_ROWS = [
  { key: "first", sender: "w-24", subject: "w-52", snippet: "w-64" },
  { key: "second", sender: "w-20", subject: "w-40", snippet: "w-72" },
  { key: "third", sender: "w-28", subject: "w-56", snippet: "w-60" },
  { key: "fourth", sender: "w-16", subject: "w-36", snippet: "w-68" },
  { key: "fifth", sender: "w-24", subject: "w-48", snippet: "w-56" },
  { key: "sixth", sender: "w-20", subject: "w-44", snippet: "w-64" },
];

export function ThreadRowSkeletons() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading threads"
      data-skeleton
      role="status"
    >
      {PLACEHOLDER_ROWS.map((row) => (
        <div className="flex flex-col gap-[3px] px-3 py-2.5" key={row.key}>
          <span className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-1.5 shrink-0" />
              <span
                className={cn(
                  "skeleton-text max-w-full text-[13px] leading-4",
                  row.sender
                )}
              >
                Sender
              </span>
            </span>
            <span className="skeleton-text w-8 text-xs leading-4">9:41</span>
          </span>
          <span
            className={cn(
              "skeleton-text ml-3.5 max-w-[calc(100%-14px)] text-[13px] leading-[18px]",
              row.subject
            )}
          >
            Subject
          </span>
          <span
            className={cn(
              "skeleton-text ml-3.5 max-w-[calc(100%-14px)] text-xs leading-4",
              row.snippet
            )}
          >
            Snippet
          </span>
        </div>
      ))}
    </div>
  );
}
