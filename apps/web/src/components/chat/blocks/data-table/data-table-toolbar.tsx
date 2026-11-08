import { Input } from "@avazal/ui/components/inputs/input";
import type { DataTableState } from "@/components/chat/blocks/data-table/use-data-table";

export function DataTableToolbar({
  caption,
  state: { filter, interactive, query },
}: {
  readonly caption: string | null;
  readonly state: DataTableState;
}) {
  if (caption === null && !interactive) {
    return null;
  }
  return (
    <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
      <span className="font-medium text-ink text-label">{caption}</span>
      {interactive ? (
        <Input
          aria-label={caption === null ? "Filter rows" : `Filter ${caption}`}
          className="h-7 w-40 text-label"
          onChange={(event) => filter(event.target.value)}
          placeholder="Filter rows…"
          value={query}
        />
      ) : null}
    </div>
  );
}
