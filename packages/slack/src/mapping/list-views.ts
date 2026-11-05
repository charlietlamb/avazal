import {
  type ListView,
  type ListViewPreset,
  type TaskFilter,
  VIEWER,
} from "@avazal/schema/tasks";
import type { SlackListView, SlackViewFilter } from "../schemas/list-views";

const SLACK_VIEWER = "viewer";
const UNNAMED_VIEW = "Untitled view";

const PRESETS: Readonly<Record<string, ListViewPreset>> = {
  all_items: "all",
  incomplete_items: "open",
  completed_items: "completed",
};

interface ListViewsMeta {
  readonly default_view?: string | null | undefined;
  readonly views?: readonly (SlackListView | null)[] | undefined;
}

const present = <A>(values: readonly (A | null)[] | null | undefined) =>
  (values ?? []).filter((value): value is A => value !== null);

const byPosition = <A extends { readonly position?: number | null }>(
  values: readonly A[]
) =>
  values
    .map((value, index) => ({ value, index }))
    .sort(
      (left, right) =>
        (left.value.position ?? Number.POSITIVE_INFINITY) -
          (right.value.position ?? Number.POSITIVE_INFINITY) ||
        left.index - right.index
    )
    .map(({ value }) => value);

const presetOf = (view: SlackListView): ListViewPreset | null =>
  PRESETS[view.default_view_key ?? ""] ??
  (view.is_all_items_view === true ? "all" : null);

/* Only "contains" has been seen on real lists; other operators are dropped. */
const toFilter = (filter: SlackViewFilter): TaskFilter[] => {
  const values = (filter.values ?? []).filter(
    (value): value is string => typeof value === "string"
  );
  return filter.operator === "contains" && values.length > 0
    ? [
        {
          fieldId: filter.column_id,
          op: {
            _tag: "Is",
            values: values.map((value) =>
              value === SLACK_VIEWER ? VIEWER : value
            ),
          },
        },
      ]
    : [];
};

const toListView = (
  view: SlackListView & { readonly type: ListView["kind"] }
): ListView => ({
  id: view.id,
  name: view.name ?? UNNAMED_VIEW,
  kind: view.type,
  preset: presetOf(view),
  columns: byPosition(present(view.columns)).map((column) => ({
    fieldId: column.id,
    visible: column.visible,
  })),
  filters: present(view.filters).flatMap(toFilter),
  sorts: present(view.sorts).map((sort) => ({
    fieldId: sort.column_id,
    direction: sort.ascending ? "asc" : "desc",
  })),
  groupBy: view.grouping?.group_by_column_id ?? null,
  showCompleted: view.show_completed_items ?? true,
});

const isShown = (
  view: SlackListView
): view is SlackListView & { readonly type: ListView["kind"] } =>
  view.type === "table" || view.type === "board";

export const toListViews = (meta: ListViewsMeta | undefined) => {
  const views = byPosition(present(meta?.views).filter(isShown)).map(
    toListView
  );
  const defaultView =
    views.find((view) => view.id === meta?.default_view)?.id ?? null;
  return { views, defaultView };
};
