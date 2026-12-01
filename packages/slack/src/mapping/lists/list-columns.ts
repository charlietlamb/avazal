import { Schema } from "effect";
import { lenient } from "../../schemas/lenient";
import { SlackListViews } from "../../schemas/lists/list-views";

export const LIST_COLUMN_CREATE = "lists.columns.create";
export const LIST_COLUMN_UPDATE = "lists.columns.update";
export const LIST_COLUMN_DELETE = "lists.columns.delete";

type ColumnOptions = Readonly<Record<string, unknown>>;

export const SLACK_COLUMN_OPTIONS = {
  text: { format: "text" },
  number: { precision: 0 },
  select: { format: "single_select", choices: [] },
  date: { format: "single", date_format: "default" },
  checkbox: undefined,
  user: {
    format: "single_entity",
    show_member_name: true,
    default_value: null,
  },
} satisfies Readonly<Record<string, ColumnOptions | undefined>>;
export type SlackColumnType = keyof typeof SLACK_COLUMN_OPTIONS;

const ListColumn = Schema.Struct({
  id: Schema.String,
  key: Schema.String,
  name: Schema.String,
  type: Schema.String,
  options: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.Unknown })
  ),
});
export type ListColumn = typeof ListColumn.Type;

const ListFile = Schema.Struct({
  list_metadata: Schema.Struct({
    schema: Schema.Array(lenient(ListColumn)),
    views: Schema.optionalWith(SlackListViews, { default: () => [] }),
  }),
});
type ListFile = typeof ListFile.Type;

export const ListFileInfo = Schema.Struct({ file: ListFile });
export const ListColumnCreated = Schema.Struct({ list: ListFile });

export const columnsOf = (file: ListFile): readonly ListColumn[] =>
  file.list_metadata.schema.filter((column) => column !== null);

export const viewsOf = (file: ListFile) =>
  file.list_metadata.views.filter((view) => view !== null);

export const columnNamed = (columns: readonly ListColumn[], name: string) =>
  columns.findLast((column) => column.name === name);

const withOptions = (
  options: ColumnOptions | undefined
): Readonly<Record<string, string>> =>
  options === undefined ? {} : { options: JSON.stringify(options) };

export const createColumnParams = (
  listId: string,
  viewId: string,
  name: string,
  type: SlackColumnType
): Readonly<Record<string, string>> => ({
  list_id: listId,
  view_id: viewId,
  name,
  type,
  ...withOptions(SLACK_COLUMN_OPTIONS[type]),
});

export const updateColumnParams = (
  listId: string,
  column: ListColumn,
  change: { readonly name?: string; readonly options?: ColumnOptions }
): Readonly<Record<string, string>> => ({
  list_id: listId,
  key: column.key,
  ...(change.name === undefined ? {} : { name: change.name }),
  ...withOptions(change.options ?? column.options),
  backfill_missing_cells_with_default: "true",
});

export const deleteColumnParams = (
  listId: string,
  key: string
): Readonly<Record<string, string>> => ({ list_id: listId, key });
