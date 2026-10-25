import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { SearchIcon } from "@/components/chat/chat-icons";

export const TOOLBAR_ACTION =
  "flex h-7 shrink-0 items-center rounded-control px-2.5 font-medium text-ink text-xs shadow-line outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30";

export function DirectoryToolbar({
  action,
  children,
  className,
  onSearch,
  placeholder,
  query,
  sort,
  tight = false,
}: {
  readonly action?: ReactNode;
  readonly children?: ReactNode;
  readonly className?: string;
  readonly onSearch: (query: string) => void;
  readonly placeholder: string;
  readonly query: string;
  readonly sort: ReactNode;
  readonly tight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-center gap-1.5 px-6 pt-3.5",
        tight ? "pb-1.5" : "pb-2.5"
      )}
    >
      <label
        className={cn(
          "flex h-7.5 w-70 shrink-0 items-center gap-2 rounded-control bg-alpha-4 px-2.5 ring-1 ring-ring-line ring-inset focus-within:ring-edge",
          className
        )}
      >
        <SearchIcon className="size-3.25 shrink-0 text-icon" />
        <input
          aria-label={placeholder}
          className="min-w-0 flex-1 bg-transparent text-ink text-label leading-4 outline-none placeholder:text-ink-subtle"
          onChange={(event) => onSearch(event.target.value)}
          placeholder={placeholder}
          type="search"
          value={query}
        />
      </label>
      {children}
      <span className="flex-1" />
      {sort}
      {action === undefined ? null : (
        <span className="ml-2 flex">{action}</span>
      )}
    </div>
  );
}
