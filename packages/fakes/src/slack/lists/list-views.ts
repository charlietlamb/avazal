import type { FakeList } from "../workspace/surfaces";
import type { JsonObject } from "../workspace/workspace-state";

const VIEW_POSITION = 1_728_323_170;
const COLUMN_POSITION = 5_000_000_000;
const DONE = "todo_completed";
const PEOPLE = new Set(["user", "todo_assignee"]);
const DATES = new Set(["date", "todo_due_date"]);

const listViewId = (listId: string, suffix: string) =>
  `View${listId.slice(2)}${suffix}`;

export const customViewId = (listId: string) => listViewId(listId, "M");

const columnId = (column: JsonObject) => String(column.id);

const columnsJson = (
  schema: readonly JsonObject[],
  order: readonly JsonObject[],
  visible: (column: JsonObject) => boolean
) =>
  schema.map((column) => ({
    id: columnId(column),
    key: String(column.key ?? column.id),
    visible: visible(column),
    position: String(COLUMN_POSITION + order.indexOf(column)),
  }));

const preset = (key: string, showCompleted: boolean) => ({
  is_all_items_view: key === "all_items",
  default_view_key: key,
  show_completed_items: showCompleted,
});

const customView = (schema: readonly JsonObject[]) => {
  const [primary, ...rest] = schema;
  const order = primary === undefined ? [] : [primary, ...[...rest].reverse()];
  const hidden = rest.at(-1);
  const person = schema.find((column) => PEOPLE.has(String(column.type)));
  const sortBy =
    schema.find((column) => DATES.has(String(column.type))) ?? primary;
  return {
    name: person === undefined ? "Sorted" : "Assigned to me",
    type: "table",
    columns: columnsJson(schema, order, (column) => column !== hidden),
    sorts:
      sortBy === undefined
        ? []
        : [{ key: sortBy.key, ascending: true, column_id: columnId(sortBy) }],
    filters:
      person === undefined
        ? []
        : [
            {
              key: person.key,
              operator: "contains",
              values: ["viewer"],
              column_id: columnId(person),
            },
          ],
    info_column_filters: [],
    is_all_items_view: false,
    show_completed_items: true,
  };
};

const withEdit = <
  View extends { readonly columns: readonly JsonObject[]; readonly id: string },
>(
  view: View,
  edit: JsonObject | undefined
) => {
  if (edit === undefined) {
    return view;
  }
  const { visibility, created: _created, ...rest } = edit;
  const shown = (visibility ?? {}) as Readonly<Record<string, boolean>>;
  return {
    ...view,
    ...rest,
    id: view.id,
    columns: view.columns.map((column) => ({
      ...column,
      visible: shown[String(column.id)] ?? column.visible,
    })),
  };
};

const createdView = (list: FakeList, id: string) => ({
  id,
  name: "Untitled view",
  type: "table",
  columns: columnsJson(list.schema, list.schema, () => true),
  sorts: [],
  filters: [],
  is_all_items_view: false,
  show_completed_items: true,
});

export const listViewsJson = (list: FakeList) => {
  const { schema } = list;
  const [primary] = schema;
  const everything = () => true;
  const done = schema.some((column) => column.type === DONE);
  const views = [
    {
      id: listViewId(list.id, "R"),
      name: "Record",
      type: "record",
      columns: columnsJson(schema, schema, (column) => column === primary),
      is_all_items_view: false,
    },
    {
      id: listViewId(list.id, "A"),
      name: "All items",
      type: "table",
      columns: columnsJson(schema, schema, everything),
      ...preset("all_items", true),
    },
    ...(done
      ? [
          {
            id: listViewId(list.id, "O"),
            name: "Incomplete items",
            type: "table",
            columns: columnsJson(schema, schema, everything),
            ...preset("incomplete_items", false),
          },
          {
            id: listViewId(list.id, "C"),
            name: "Completed items",
            type: "table",
            columns: columnsJson(schema, schema, everything),
            ...preset("completed_items", true),
          },
        ]
      : []),
    { id: customViewId(list.id), ...customView(schema) },
    ...[...list.viewEdits]
      .filter(([, edit]) => edit.created === true)
      .map(([id]) => createdView(list, id)),
  ].map((view) => withEdit(view, list.viewEdits.get(view.id)));
  return {
    default_view: "",
    views: views.map((view, index) => ({
      ...view,
      is_locked: false,
      position: String(VIEW_POSITION + index),
      created_by: list.creator,
      stick_column_left: false,
    })),
  };
};
