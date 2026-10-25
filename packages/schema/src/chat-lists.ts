import { Schema } from "effect";
import { Member } from "./chat";
import { ExternalId } from "./chat-ids";
import { ProviderLink } from "./chat-surfaces";

export const ListOption = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  color: Schema.NullOr(Schema.String),
});
export type ListOption = typeof ListOption.Type;

export const ListColumnKind = Schema.Literal(
  "text",
  "select",
  "person",
  "date",
  "number",
  "checkbox",
  "comments",
  "other"
);
export type ListColumnKind = typeof ListColumnKind.Type;

export const ListColumn = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  kind: ListColumnKind,
  primary: Schema.Boolean,
  editable: Schema.Boolean,
  options: Schema.Array(ListOption),
});
export type ListColumn = typeof ListColumn.Type;

export const ListCell = Schema.Union(
  Schema.TaggedStruct("Text", { text: Schema.String }),
  Schema.TaggedStruct("Select", { optionIds: Schema.Array(Schema.String) }),
  Schema.TaggedStruct("Person", { memberIds: Schema.Array(ExternalId) }),
  Schema.TaggedStruct("Date", {
    date: Schema.String.pipe(Schema.pattern(/^\d{4}-\d{2}-\d{2}$/)),
  }),
  Schema.TaggedStruct("Number", { value: Schema.Number }),
  Schema.TaggedStruct("Checkbox", { checked: Schema.Boolean }),
  Schema.TaggedStruct("Comments", { count: Schema.NonNegativeInt }),
  Schema.TaggedStruct("Empty", {})
);
export type ListCell = typeof ListCell.Type;

export const ListItem = Schema.Struct({
  id: ExternalId,
  cells: Schema.Record({ key: Schema.String, value: ListCell }),
});
export type ListItem = typeof ListItem.Type;

export const ChatList = Schema.Struct({
  fileId: ExternalId,
  title: Schema.String,
  columns: Schema.Array(ListColumn),
  items: Schema.Array(ListItem),
  members: Schema.Array(Member),
  link: Schema.NullOr(ProviderLink),
});
export type ChatList = typeof ChatList.Type;

export const ListCellUpdate = Schema.Struct({
  columnId: Schema.String,
  cell: ListCell,
});
export type ListCellUpdate = typeof ListCellUpdate.Type;
