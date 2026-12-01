import type {
  FieldKind,
  SortDirection,
  TaskField,
  TaskView,
} from "@avazal/schema/tasks/tasks";
import { toggle } from "@avazal/ui/lib/state/toggle";

export type ViewEdit = (view: TaskView) => TaskView;

const GROUPABLE: ReadonlySet<FieldKind> = new Set([
  "Choice",
  "Person",
  "Checkbox",
  "Date",
  "Agent",
]);

export const isGroupable = (field: TaskField) => GROUPABLE.has(field.type._tag);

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

export const clearFilters: ViewEdit = (view) => ({ ...view, filters: [] });

export const toggleHidden =
  (fieldId: string): ViewEdit =>
  (view) => ({ ...view, hidden: toggle(view.hidden, fieldId) });

export const toggleFrozen: ViewEdit = (view) => ({
  ...view,
  frozen: view.frozen > 0 ? 0 : 1,
});
