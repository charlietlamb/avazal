import { ExternalId } from "@avazal/schema/chat/ids";
import {
  EMPTY_VALUE,
  type FieldValue,
  type Task,
  type TaskField,
  valueFits,
} from "@avazal/schema/tasks/tasks";
import { Option, Schema } from "effect";
import { SlackListColumn, SlackListItem } from "../../schemas/surfaces";
import { numbers } from "../lists/list-values";
import { codecOf, roleOf } from "./task-codecs";

export const toTaskField = (column: SlackListColumn): TaskField => {
  const codec = codecOf(column);
  return {
    id: column.id,
    name: column.name ?? column.key ?? column.id,
    type: codec.type(column),
    role: roleOf(column, codec),
    editable: codec.editable,
    system: codec.system,
  };
};

const fieldsByColumn = (columns: readonly SlackListColumn[]) =>
  new Map(columns.map((column) => [column.id, codecOf(column)]));

const dateOf = (value: unknown): Date | null => {
  const seconds = numbers(typeof value === "string" ? Number(value) : value)[0];
  return seconds === undefined ? null : new Date(seconds * 1000);
};

export const toTask = (
  columns: readonly SlackListColumn[],
  item: SlackListItem
): Task => {
  const codecs = fieldsByColumn(columns);
  const byColumn = new Map(
    item.fields.map((field) => [field.column_id, field])
  );
  return {
    id: ExternalId.make(item.id),
    values: Object.fromEntries(
      columns.map((column) => {
        const field = byColumn.get(column.id);
        const codec = codecs.get(column.id);
        return [
          column.id,
          field === undefined || codec === undefined
            ? EMPTY_VALUE
            : codec.decode(field, column),
        ];
      })
    ),
    createdAt: dateOf(item.date_created),
    createdBy:
      item.created_by === undefined ? null : ExternalId.make(item.created_by),
    updatedAt: dateOf(item.updated_timestamp),
    comments: null,
    position: item.position ?? null,
    viewPositions: item.view_positions ?? {},
  };
};

export type CellPlan =
  | { readonly _tag: "Refused"; readonly reason: string }
  | { readonly _tag: "Cell"; readonly cell: Readonly<Record<string, unknown>> };

export const slackCell = (
  column: SlackListColumn | undefined,
  value: FieldValue
): CellPlan => {
  if (column === undefined) {
    return { _tag: "Refused", reason: "This field no longer exists" };
  }
  const codec = codecOf(column);
  if (!codec.editable || codec.key === null) {
    return { _tag: "Refused", reason: "This field can only change in Slack" };
  }
  if (!valueFits(codec.type(column), value)) {
    return {
      _tag: "Refused",
      reason: `${column.name ?? "This field"} can't hold that value`,
    };
  }
  return {
    _tag: "Cell",
    cell: { column_id: column.id, [codec.key]: codec.encode(value) },
  };
};

const ListRecord = Schema.Struct({
  record: Schema.Struct({
    record_id: Schema.String,
    fields: Schema.Array(Schema.Unknown),
  }),
  schema: Schema.Array(SlackListColumn),
});
const decodeListRecord = Schema.decodeUnknownOption(ListRecord);
const decodeListItem = Schema.decodeUnknownOption(SlackListItem);

export const listRecordTask = (raw: unknown) =>
  Option.gen(function* () {
    const { record, schema } = yield* decodeListRecord(raw);
    const item = yield* decodeListItem({
      id: record.record_id,
      fields: record.fields,
    });
    return { fields: schema.map(toTaskField), task: toTask(schema, item) };
  }).pipe(Option.getOrNull);
