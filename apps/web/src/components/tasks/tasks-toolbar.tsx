import type { TaskField } from "@avazal/schema/tasks/tasks";
import { Button } from "@avazal/ui/components/buttons/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import { DisplayMenu } from "@/components/tasks/menus/display/display-menu";
import { FilterMenu } from "@/components/tasks/menus/filter-menu";
import { FilterGlyph } from "@/components/tasks/table/sheet-icons";
import { useTasks } from "@/components/tasks/tasks-context";
import { TasksSearch } from "@/components/tasks/tasks-search";
import { toolPill } from "@/components/tasks/tool-class";
import { ViewChips } from "@/components/tasks/views/view-chips";
import { ViewSave } from "@/components/tasks/views/view-save";
import { ViewTabs } from "@/components/tasks/views/view-tabs";
import type { ViewTab } from "@/tasks/views/list-views";

export function TasksToolbar({
  counts,
  dropped,
  loading,
  onSearch,
  onTab,
  properties,
  search,
  tabs,
}: {
  readonly counts: ReadonlyMap<string, number>;
  readonly dropped: readonly TaskField[];
  readonly loading: boolean;
  readonly onSearch: (search: string) => void;
  readonly onTab: (tabId: string) => void;
  readonly properties: readonly TaskField[];
  readonly search: string;
  readonly tabs: readonly ViewTab[];
}) {
  const { setAdding, source, tab, view } = useTasks();
  const canCreate = loading || source.capabilities.create;
  const newRef = useShortcutClick<HTMLButtonElement>("n", {
    disabled: !canCreate,
  });
  return (
    <>
      <div
        className="flex h-11 shrink-0 items-center gap-1"
        data-design="todo-toolbar"
      >
        <ViewTabs
          active={tab.id}
          counts={loading ? null : counts}
          onChange={onTab}
          tabs={tabs}
        />
        <TasksSearch label={source.title} onSearch={onSearch} search={search} />
        <ViewSave />
        <FilterMenu className={toolPill(view.filters.length > 0)} shortcut="f">
          <FilterGlyph />
          Filter
        </FilterMenu>
        <DisplayMenu dropped={dropped} fields={properties} />
        {canCreate ? (
          <Button
            aria-keyshortcuts="N"
            className="ml-1 gap-2 pr-1.5 pl-2.5"
            data-design="todo-new-item"
            onClick={() => setAdding({})}
            ref={newRef}
            size="mail"
            variant="brand"
          >
            New item
            <KbdChord aria-hidden keys="n" variant="brand-tile" />
          </Button>
        ) : null}
      </div>
      <ViewChips />
    </>
  );
}
