import type { TableToolbarContextValue } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import type { TasksContextValue } from "@/components/tasks/tasks-context";
import {
  taskDates,
  taskFilterFields,
} from "@/tasks/filters/task-filter-fields";

export const taskToolbar = (
  { edit, nameOf, source, today, view }: TasksContextValue,
  search: string,
  setSearch: (search: string) => void,
  me: string | null,
  viewerId: string | null
): TableToolbarContextValue => ({
  actions: {
    setFilters: (filters) => edit((current) => ({ ...current, filters })),
    setSearch,
  },
  meta: {
    dates: taskDates(today),
    design: "todo",
    fields: taskFilterFields(source, nameOf, me, view.filters, viewerId),
  },
  state: { filters: view.filters, search },
});
