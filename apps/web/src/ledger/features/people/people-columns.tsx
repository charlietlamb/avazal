import { cn } from "@avazal/ui/lib/utils";

export const PEOPLE_COLUMN = {
  name: "min-w-0 w-50 shrink",
  sources:
    "w-20 shrink-0 overflow-clip max-lg:min-w-0 max-lg:shrink max-lg:grow max-lg:basis-0",
  latest: "min-w-0 grow basis-0 max-lg:hidden",
  chain: "w-24 shrink-0 max-xl:hidden",
  active: "w-14 shrink-0 text-right",
} as const;

const HEADING = "truncate text-ink-faint text-xs/4";

export function PeopleColumns() {
  return (
    <div
      aria-hidden
      className="sticky top-0 z-1 flex h-9 shrink-0 items-center gap-2.5 bg-panel px-2 shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]"
    >
      <span className="w-5 shrink-0" />
      <span className={cn(PEOPLE_COLUMN.name, HEADING)}>Name</span>
      <span className={cn(PEOPLE_COLUMN.sources, HEADING)}>Sources</span>
      <span className={cn(PEOPLE_COLUMN.latest, HEADING)}>Latest</span>
      <span className={cn(PEOPLE_COLUMN.chain, HEADING)}>Chain</span>
      <span className={cn(PEOPLE_COLUMN.active, HEADING)}>Active</span>
    </div>
  );
}
