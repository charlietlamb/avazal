import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useShortcutClick } from "@avazal/ui/hooks/use-shortcut-click";
import { plural } from "@avazal/ui/lib/plural";
import { FilterMenu } from "@/components/tasks/filter-menu";
import { GroupMenu } from "@/components/tasks/group-menu";
import { SortMenu } from "@/components/tasks/sort-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { TasksSearch } from "@/components/tasks/tasks-search";
import type { AppliedView } from "@/tasks/apply-view";

const countLabel = (applied: AppliedView, narrowed: boolean) => {
  if (narrowed) {
    return `${applied.shown} of ${applied.total}`;
  }
  return applied.completed === null
    ? plural(applied.total, "item")
    : `${applied.open} open · ${applied.done} done`;
};

export function TasksToolbar({
  applied,
  loading,
  narrowed,
  onSearch,
  search,
}: {
  readonly applied: AppliedView;
  readonly loading: boolean;
  readonly narrowed: boolean;
  readonly onSearch: (search: string) => void;
  readonly search: string;
}) {
  const { setAdding, source } = useTasks();
  const canCreate = loading || source.capabilities.create;
  const newRef = useShortcutClick<HTMLButtonElement>("n", {
    disabled: !canCreate,
  });
  return (
    <div
      className="flex h-11 shrink-0 items-center gap-1 px-6"
      data-design="todo-toolbar"
    >
      <h2 className="truncate font-semibold text-ink text-title tracking-control">
        {source.title}
      </h2>
      {loading ? (
        <span
          className="ml-1.5 h-2.5 w-16 shrink-0 rounded-tile bg-alpha-4"
          data-design="todo-count"
        />
      ) : (
        <span className="shrink-0 pl-1.5 text-ink-subtle text-label tabular-nums leading-4.5">
          {countLabel(applied, narrowed)}
        </span>
      )}
      <span className="flex-1" />
      <TasksSearch label={source.title} onSearch={onSearch} search={search} />
      <FilterMenu />
      <SortMenu />
      <GroupMenu />
      {canCreate ? (
        <Button
          aria-keyshortcuts="N"
          className="ml-1.5 gap-1.5 pr-1.5"
          data-design="todo-new-item"
          onClick={() => setAdding(true)}
          ref={newRef}
          size="mail"
          variant="brand"
        >
          New item
          <KbdChord aria-hidden keys="n" variant="brand-tile" />
        </Button>
      ) : null}
    </div>
  );
}
