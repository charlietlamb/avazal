import { Button } from "@avazal/ui/components/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useShortcutClick } from "@avazal/ui/hooks/use-shortcut-click";
import { plural } from "@avazal/ui/lib/plural";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { FilterMenu } from "@/components/tasks/filter-menu";
import { GroupMenu } from "@/components/tasks/group-menu";
import { SortMenu } from "@/components/tasks/sort-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import type { AppliedView } from "@/tasks/apply-view";

const countLabel = (applied: AppliedView) =>
  applied.shown === applied.total
    ? plural(applied.total, "item")
    : `${applied.shown} of ${applied.total}`;

export function TasksToolbar({
  applied,
  onSearch,
  search,
}: {
  readonly applied: AppliedView;
  readonly onSearch: (search: string) => void;
  readonly search: string;
}) {
  const { setAdding, source } = useTasks();
  const canCreate = source.capabilities.create;
  const newRef = useShortcutClick<HTMLButtonElement>("n", {
    disabled: !canCreate,
  });
  return (
    <div className="flex h-13 shrink-0 items-center gap-1 px-6">
      <h2 className="truncate font-semibold text-ink text-title tracking-control">
        {source.title}
      </h2>
      <span className="shrink-0 pl-1.5 text-ink-subtle text-label tabular-nums">
        {countLabel(applied)}
      </span>
      <span className="flex-1" />
      <label className="flex h-7 w-40 items-center gap-1.5 rounded-control px-2 text-ink-muted focus-within:inset-ring focus-within:inset-ring-ring-line hover:bg-alpha-4">
        <MagnifyingGlassIcon className="size-3.5 shrink-0 text-icon" />
        <input
          aria-label={`Search ${source.title}`}
          className="w-full min-w-0 bg-transparent text-ink text-label outline-none placeholder:text-ink-subtle"
          onChange={(event) => onSearch(event.currentTarget.value)}
          placeholder="Search"
          value={search}
        />
      </label>
      <FilterMenu />
      <SortMenu />
      <GroupMenu />
      {canCreate ? (
        <Button
          aria-keyshortcuts="N"
          className="ml-1.5 gap-1.5"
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
