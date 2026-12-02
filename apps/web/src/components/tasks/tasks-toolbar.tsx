import type { TaskField } from "@avazal/schema/tasks/tasks";
import { TableToolbar } from "@avazal/ui/components/table-toolbar/table-toolbar";
import { DisplayMenu } from "@/components/tasks/menus/display/display-menu";
import { useTasks } from "@/components/tasks/tasks-context";
import { ViewSave } from "@/components/tasks/views/view-save";
import type { ViewTab } from "@/tasks/views/list-views";

export function TasksToolbar({
  counts,
  loading,
  onTab,
  properties,
  tabs,
}: {
  readonly counts: ReadonlyMap<string, number> | null;
  readonly loading: boolean;
  readonly onTab: (tabId: string) => void;
  readonly properties: readonly TaskField[];
  readonly tabs: readonly ViewTab[];
}) {
  const { setAdding, source, tab } = useTasks("setAdding", "source", "tab");
  return (
    <>
      <TableToolbar.Bar>
        <TableToolbar.Tabs
          active={tab.id}
          counts={counts}
          onChange={onTab}
          tabs={tabs}
        />
        <TableToolbar.Search label={source.title} />
        <ViewSave />
        <TableToolbar.Filter />
        <DisplayMenu fields={properties} />
        {loading || source.capabilities.create ? (
          <TableToolbar.Action
            className="pr-1.5 font-semibold text-xs [&>kbd]:size-4 [&>svg]:size-3.5"
            data-design="todo-new-item"
            onClick={() => setAdding({})}
            variant="brand"
          >
            New item
          </TableToolbar.Action>
        ) : null}
      </TableToolbar.Bar>
      <TableToolbar.Chips />
    </>
  );
}
