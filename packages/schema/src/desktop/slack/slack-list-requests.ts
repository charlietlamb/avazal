import { Schema } from "effect";
import { Filter } from "../../filters/filter";
import { TaskCommentThread } from "../../tasks/comments";
import { ListViewColumn, TaskSort } from "../../tasks/tasks";
import { SlackFailure } from "./slack-failure";
import { WorkspaceTarget } from "./slack-target";

export const SlackListViewTarget = Schema.Union(
  Schema.TaggedStruct("Update", { viewId: Schema.String }),
  Schema.TaggedStruct("Create", { name: Schema.String })
);
export type SlackListViewTarget = typeof SlackListViewTarget.Type;

const ListViewWriteFields = {
  ...WorkspaceTarget,
  fileId: Schema.String,
  target: SlackListViewTarget,
  columns: Schema.Array(ListViewColumn),
  filters: Schema.Array(Filter),
  sorts: Schema.Array(TaskSort),
  groupBy: Schema.NullOr(Schema.String),
  hidden: Schema.Array(Schema.String),
};
export const SlackListViewWrite = Schema.Struct(ListViewWriteFields);
export type SlackListViewWrite = typeof SlackListViewWrite.Type;

export class WriteListView extends Schema.TaggedRequest<WriteListView>()(
  "WriteListView",
  {
    failure: SlackFailure,
    success: Schema.String,
    payload: ListViewWriteFields,
  }
) {}

export class SetListItemArchived extends Schema.TaggedRequest<SetListItemArchived>()(
  "SetListItemArchived",
  {
    failure: SlackFailure,
    success: Schema.Void,
    payload: {
      ...WorkspaceTarget,
      fileId: Schema.String,
      itemId: Schema.String,
      archived: Schema.Boolean,
    },
  }
) {}

export class ReadListComments extends Schema.TaggedRequest<ReadListComments>()(
  "ReadListComments",
  {
    failure: SlackFailure,
    success: TaskCommentThread,
    payload: {
      ...WorkspaceTarget,
      fileId: Schema.String,
      itemId: Schema.String,
      cursor: Schema.optional(Schema.String),
    },
  }
) {}
