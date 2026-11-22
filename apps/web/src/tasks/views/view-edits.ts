import type {
  FieldKind,
  SortDirection,
  TaskField,
  TaskFilter,
  TaskView,
} from "@avazal/schema/tasks/tasks";

export type ViewEdit = (view: TaskView) => TaskView;

const GROUPABLE: ReadonlySet<FieldKind> = new Set([
  "Choice",
  "Person",
  "Checkbox",
  "Date",
]);

export const isGroupable = (field: TaskField) => GROUPABLE.has(field.type._tag);

export const toggle = (list: readonly string[], id: string) =>
  list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];

export const sortBy =
  (fieldId: string, direction: SortDirection): ViewEdit =>
  (view) => ({ ...view, sorts: [{ fieldId, direction }] });

export const clearSort: ViewEdit = (view) => ({ ...view, sorts: [] });

export const groupBy =
  (fieldId: string | null): ViewEdit =>
  (view) => ({
    ...view,
    groupBy: fieldId,
    collapsed: [],
  });

export const toggleCollapsed =
  (key: string | null): ViewEdit =>
  (view) => ({ ...view, collapsed: toggle(view.collapsed, key ?? "") });

export const showColumn =
  (fieldId: string): ViewEdit =>
  (view) => ({
    ...view,
    hidden: view.hidden.filter((entry) => entry !== fieldId),
  });

export const addFilter =
  (filter: TaskFilter): ViewEdit =>
  (view) => ({
    ...view,
    filters: [
      ...view.filters.filter((entry) => entry.fieldId !== filter.fieldId),
      filter,
    ],
  });

export const replaceFilter =
  (fieldId: string, filter: TaskFilter): ViewEdit =>
  (view) => ({
    ...view,
    filters: view.filters
      .filter(
        (entry) => entry.fieldId === fieldId || entry.fieldId !== filter.fieldId
      )
      .map((entry) => (entry.fieldId === fieldId ? filter : entry)),
  });

export const removeFilter =
  (fieldId: string): ViewEdit =>
  (view) => ({
    ...view,
    filters: view.filters.filter((entry) => entry.fieldId !== fieldId),
  });

export const clearFilters: ViewEdit = (view) => ({ ...view, filters: [] });

export const toggleHidden =
  (fieldId: string): ViewEdit =>
  (view) => ({ ...view, hidden: toggle(view.hidden, fieldId) });

export const toggleFrozen: ViewEdit = (view) => ({
  ...view,
  frozen: view.frozen > 0 ? 0 : 1,
});
