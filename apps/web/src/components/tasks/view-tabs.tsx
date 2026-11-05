import { cn } from "@avazal/ui/lib/utils";
import type { ViewTab } from "@/tasks/list-views";

export function ViewTabs({
  active,
  counts,
  loading,
  onChange,
  tabs,
}: {
  readonly active: string;
  readonly counts: ReadonlyMap<string, number>;
  readonly loading: boolean;
  readonly onChange: (tabId: string) => void;
  readonly tabs: readonly ViewTab[];
}) {
  return (
    <div
      aria-label="Views"
      className="flex min-w-0 shrink items-center gap-0.5 overflow-hidden"
      role="tablist"
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            aria-selected={selected}
            className={cn(
              "flex h-6.5 shrink-0 items-center gap-1.5 rounded-sm px-2.25 font-medium text-label leading-4 outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted",
              selected ? "bg-chip text-ink" : "text-ink-muted"
            )}
            data-design="todo-view"
            key={tab.id}
            onClick={() => onChange(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}
            <span className="min-w-1.5 font-normal text-ink-faint text-xs tabular-nums leading-4">
              {loading ? "" : (counts.get(tab.id) ?? 0)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
