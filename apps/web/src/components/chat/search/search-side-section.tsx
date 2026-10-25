import type { ReactNode } from "react";
import { SearchCard } from "@/components/chat/search/search-card";

export function SearchSideSection({
  children,
  count,
  label,
  onSeeAll,
}: {
  readonly children: ReactNode;
  readonly count: number;
  readonly label: string;
  readonly onSeeAll: () => void;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between font-medium text-xs leading-4">
        <h3 className="text-ink-faint tabular-nums">
          {label} · {count}
        </h3>
        <button
          className="rounded-xs text-ink-muted outline-none hover:text-ink focus-visible:text-ink"
          onClick={onSeeAll}
          type="button"
        >
          See all
        </button>
      </div>
      <SearchCard>{children}</SearchCard>
    </section>
  );
}
