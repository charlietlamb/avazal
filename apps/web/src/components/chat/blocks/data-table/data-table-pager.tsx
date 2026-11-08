import { Button } from "@avazal/ui/components/buttons/button";
import type { DataTableState } from "@/components/chat/blocks/data-table/use-data-table";

export function DataTablePager({
  state: { goTo, interactive, result },
}: {
  readonly state: DataTableState;
}) {
  if (!interactive) {
    return null;
  }
  return (
    <div className="flex items-center justify-between gap-2">
      <span aria-live="polite" className="text-ink-muted text-xs tabular-nums">
        {result.total} rows · {result.page + 1} of {result.pages}
      </span>
      <div className="flex gap-1">
        <Button
          disabled={result.page === 0}
          onClick={() => goTo(result.page - 1)}
          size="compact-sm"
          variant="ghost"
        >
          Previous
        </Button>
        <Button
          disabled={result.page + 1 === result.pages}
          onClick={() => goTo(result.page + 1)}
          size="compact-sm"
          variant="ghost"
        >
          Next
        </Button>
      </div>
    </div>
  );
}
