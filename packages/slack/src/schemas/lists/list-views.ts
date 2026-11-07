import { Schema } from "effect";
import { LenientNumber, lenient } from "../lenient";

export const SlackViewColumn = Schema.Struct({
  id: Schema.String,
  key: Schema.optional(Schema.String),
  visible: Schema.Boolean,
  position: LenientNumber,
  width: Schema.optional(Schema.NullOr(Schema.Number)),
});
export type SlackViewColumn = typeof SlackViewColumn.Type;

export const SlackViewFilter = Schema.Struct({
  column_id: Schema.String,
  key: Schema.optional(Schema.String),
  operator: Schema.String,
  values: Schema.optional(Schema.NullOr(Schema.Array(Schema.Unknown))),
});
export type SlackViewFilter = typeof SlackViewFilter.Type;

export const SlackViewSort = Schema.Struct({
  column_id: Schema.String,
  key: Schema.optional(Schema.String),
  ascending: Schema.Boolean,
});

const SlackViewGrouping = Schema.Struct({
  group_by: Schema.optional(Schema.NullOr(Schema.String)),
  group_by_column_id: Schema.optional(Schema.NullOr(Schema.String)),
});

export const SlackListView = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(Schema.NullOr(Schema.String)),
  type: Schema.String,
  position: Schema.optional(LenientNumber),
  is_all_items_view: Schema.optional(Schema.NullOr(Schema.Boolean)),
  default_view_key: Schema.optional(Schema.NullOr(Schema.String)),
  show_completed_items: Schema.optional(Schema.NullOr(Schema.Boolean)),
  columns: Schema.optional(Schema.Array(lenient(SlackViewColumn))),
  sorts: Schema.optional(Schema.NullOr(Schema.Array(lenient(SlackViewSort)))),
  filters: Schema.optional(
    Schema.NullOr(Schema.Array(lenient(SlackViewFilter)))
  ),
  grouping: Schema.optional(lenient(SlackViewGrouping)),
});
export type SlackListView = typeof SlackListView.Type;

export const SlackListViews = Schema.Array(lenient(SlackListView));
