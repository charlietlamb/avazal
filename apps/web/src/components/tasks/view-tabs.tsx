import { cn } from "@avazal/ui/lib/utils";
import type { ViewTab } from "@/tasks/list-views";

const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
};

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
      onKeyDown={(event) => {
        const step = STEPS[event.key];
        const at = tabs.findIndex((tab) => tab.id === active);
        const next = step === undefined ? undefined : tabs[at + step];
        if (next !== undefined) {
          event.preventDefault();
          onChange(next.id);
          event.currentTarget
            .querySelectorAll<HTMLElement>('[role="tab"]')
            [at + (step ?? 0)]?.focus();
        }
      }}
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
            tabIndex={selected ? 0 : -1}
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
