import {
  isRecord,
  jsonParam,
  type Params,
  SlackError,
  textParam,
} from "../http/params";
import type { FakeList } from "../workspace/surfaces";
import type { JsonObject } from "../workspace/workspace-state";

const OPERATORS = new Set([
  "contains",
  "does_not_contain",
  "is_empty",
  "is_not_empty",
  "greater_than",
  "less_than",
]);

const keyOf = (list: FakeList, columnId: unknown) => {
  const column = list.schema.find((entry) => entry.id === columnId);
  if (column === undefined) {
    throw new SlackError({ code: "invalid_column" });
  }
  return String(column.key ?? column.id);
};

const arrayParam = (params: Params, key: string) => {
  const value = jsonParam(params, key);
  if (value === undefined) {
    return;
  }
  if (!(Array.isArray(value) && value.every(isRecord))) {
    throw new SlackError({ code: "invalid_arguments" });
  }
  return value;
};

const filtersOf = (list: FakeList, params: Params) =>
  arrayParam(params, "filters")?.map((filter) => {
    if (!OPERATORS.has(String(filter.operator))) {
      throw new SlackError({ code: "invalid_filter_operator" });
    }
    return {
      key: keyOf(list, filter.column_id),
      operator: filter.operator,
      values: Array.isArray(filter.values) ? filter.values : [],
      typed_values: [],
      column_id: filter.column_id,
    };
  });

const sortsOf = (list: FakeList, params: Params) =>
  arrayParam(params, "sorts")?.map((sort) => ({
    key: keyOf(list, sort.column_id),
    ascending: sort.ascending === true,
    column_id: sort.column_id,
  }));

const groupingOf = (params: Params) => {
  const value = jsonParam(params, "grouping");
  if (value === undefined) {
    return;
  }
  const column = isRecord(value) ? value.group_by_column_id : undefined;
  return typeof column === "string" && column !== ""
    ? { group_by_column_id: column }
    : {};
};

const visibilityOf = (params: Params) => {
  const columns = arrayParam(params, "columns");
  return columns === undefined
    ? undefined
    : new Map(columns.map((column) => [column.id, column.visible === true]));
};

/* What lists.views.create and lists.views.update change, in the shape files.info reads back. */
export const viewEdit = (list: FakeList, params: Params): JsonObject => {
  const edit: Record<string, unknown> = {};
  const name = textParam(params, "name");
  const filters = filtersOf(list, params);
  const sorts = sortsOf(list, params);
  const grouping = groupingOf(params);
  const visibility = visibilityOf(params);
  if (name !== undefined) {
    edit.name = name;
  }
  if (filters !== undefined) {
    edit.filters = filters;
  }
  if (sorts !== undefined) {
    edit.sorts = sorts;
  }
  if (grouping !== undefined) {
    edit.grouping = grouping;
  }
  if (visibility !== undefined) {
    edit.visibility = Object.fromEntries(visibility);
  }
  return edit;
};
