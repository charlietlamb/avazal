import { Schema } from "effect";
import { ListViewColumn, TaskFilter, TaskSort } from "../tasks/tasks";

export const SlackListViewTarget = Schema.Union(
  Schema.TaggedStruct("Update", { viewId: Schema.String }),
  Schema.TaggedStruct("Create", { name: Schema.String })
);
export type SlackListViewTarget = typeof SlackListViewTarget.Type;

export const SlackListViewWrite = Schema.Struct({
  workspaceId: Schema.String,
  fileId: Schema.String,
  target: SlackListViewTarget,
  columns: Schema.Array(ListViewColumn),
  filters: Schema.Array(TaskFilter),
  sorts: Schema.Array(TaskSort),
  groupBy: Schema.NullOr(Schema.String),
  hidden: Schema.Array(Schema.String),
});
export type SlackListViewWrite = typeof SlackListViewWrite.Type;

export const SlackListViewOutcome = Schema.Union(
  Schema.TaggedStruct("Saved", { viewId: Schema.String }),
  Schema.TaggedStruct("NotSaved", { reason: Schema.String })
);
export type SlackListViewOutcome = typeof SlackListViewOutcome.Type;
