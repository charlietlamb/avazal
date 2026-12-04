import { Filter } from "@avazal/contracts/filters/filter";
import { Schema } from "effect";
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

const ProvenSlackColumnType = Schema.Literal("text");

const ListColumnTarget = {
  ...WorkspaceTarget,
  fileId: Schema.String,
  columnId: Schema.String,
};

export class CreateListColumn extends Schema.TaggedRequest<CreateListColumn>()(
  "CreateListColumn",
  {
    failure: SlackFailure,
    success: Schema.Struct({ id: Schema.String, key: Schema.String }),
    payload: {
      ...WorkspaceTarget,
      fileId: Schema.String,
      viewId: Schema.String,
      name: Schema.String,
      type: ProvenSlackColumnType,
    },
  }
) {}

export class RenameListColumn extends Schema.TaggedRequest<RenameListColumn>()(
  "RenameListColumn",
  {
    failure: SlackFailure,
    success: Schema.Void,
    payload: { ...ListColumnTarget, name: Schema.String },
  }
) {}

export class DeleteListColumn extends Schema.TaggedRequest<DeleteListColumn>()(
  "DeleteListColumn",
  { failure: SlackFailure, success: Schema.Void, payload: ListColumnTarget }
) {}
