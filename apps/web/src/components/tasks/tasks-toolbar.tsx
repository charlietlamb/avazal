import { Button } from "@avazal/ui/components/buttons/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import { FilterMenu } from "@/components/tasks/menus/filter-menu";
import { GroupMenu } from "@/components/tasks/menus/group-menu";
import { SortMenu } from "@/components/tasks/menus/sort-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { TasksSearch } from "@/components/tasks/tasks-search";
import { ViewChips } from "@/components/tasks/views/view-chips";
import { ViewSave } from "@/components/tasks/views/view-save";
import { ViewTabs } from "@/components/tasks/views/view-tabs";
import type { ViewTab } from "@/tasks/views/list-views";

export function TasksToolbar({
  counts,
  loading,
  onSearch,
  onTab,
  search,
  tabs,
}: {
  readonly counts: ReadonlyMap<string, number>;
  readonly loading: boolean;
  readonly onSearch: (search: string) => void;
  readonly onTab: (tabId: string) => void;
  readonly search: string;
  readonly tabs: readonly ViewTab[];
}) {
  const { setAdding, source, tab } = useTasks();
  const canCreate = loading || source.capabilities.create;
  const newRef = useShortcutClick<HTMLButtonElement>("n", {
    disabled: !canCreate,
  });
  return (
    <div
      className="flex h-11 shrink-0 items-center gap-0.5"
      data-design="todo-toolbar"
    >
      <ViewTabs
        active={tab.id}
        counts={loading ? null : counts}
        onChange={onTab}
        tabs={tabs}
      >
        <ViewChips />
        <ViewSave />
      </ViewTabs>
      <span className="flex items-center gap-px">
        <TasksSearch label={source.title} onSearch={onSearch} search={search} />
        <FilterMenu />
        <SortMenu />
        <GroupMenu />
      </span>
      {canCreate ? (
        <Button
          aria-keyshortcuts="N"
          className="ml-1.5 gap-2 pr-1.5 pl-2.5"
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
