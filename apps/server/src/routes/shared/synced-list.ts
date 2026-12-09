import type { TaskRow } from "@avazal/chat/domain/tasks/task-changes";
import type { Member } from "@avazal/schema/chat/chat";
import { toExternalId } from "@avazal/schema/chat/ids";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { slackListUrl } from "@avazal/schema/refs/parsers/slack";
import {
  fieldWithRole,
  type Task,
  type TaskField,
  TaskFieldId,
  type TaskSource,
} from "@avazal/schema/tasks/tasks";
import { Record } from "effect";
import type { SharedReach } from "./shared-access";

const FIELDS: readonly TaskField[] = [
  {
    id: TaskFieldId.make("title"),
    name: "Item",
    type: { _tag: "Text" },
    role: "title",
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("done"),
    name: "Done",
    type: { _tag: "Checkbox" },
    role: "done",
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
  {
    id: TaskFieldId.make("assignee"),
    name: "Assignee",
    type: { _tag: "Person", multi: true },
    role: "assignee",
    editable: true,
    system: false,
    origin: "source",
    sync: null,
  },
];

export const isSyncedField = (fieldId: string) =>
  FIELDS.some((field) => field.id === fieldId);

const renamed = (
  from: readonly TaskField[],
  to: readonly TaskField[],
  fieldId: string
) => {
  const role = from.find((field) => field.id === fieldId)?.role;
  return (role && fieldWithRole(to, role)?.id) ?? fieldId;
};

export const syncedFieldMap = (live: readonly TaskField[]) => ({
  toLive: (fieldId: string) => renamed(FIELDS, live, fieldId),
  toSynced: <T extends Task>(task: T): T => ({
    ...task,
    values: Record.mapKeys(task.values, (fieldId) =>
      renamed(live, FIELDS, fieldId)
    ),
  }),
});

export const SAME_FIELDS = {
  toLive: (fieldId: string) => fieldId,
  toSynced: <T extends Task>(task: T): T => task,
};

const taskOf = (row: TaskRow): Task => ({
  id: toExternalId(row.itemId),
  values: {
    title: { _tag: "Text", rich: plainRichText(row.title) },
    done: { _tag: "Checkbox", checked: row.done },
    assignee: {
      _tag: "People",
      ids: row.assigneeIds.map((id) => toExternalId(id)),
    },
  },
  createdAt: null,
  createdBy: row.creatorId === null ? null : toExternalId(row.creatorId),
  updatedAt: row.updatedAt,
  comments: row.commentCount,
  position: null,
  viewPositions: {},
});

export const syncedList = (
  reach: SharedReach,
  rows: readonly TaskRow[],
  members: readonly Member[]
): TaskSource => {
  const url = slackListUrl(
    reach.place.workspaceExternalId,
    reach.place.fileId,
    null
  );
  return {
    ref: {
      _tag: "SlackList",
      conversationId: reach.host.id,
      fileId: reach.place.fileId,
    },
    title: reach.place.title,
    fields: FIELDS,
    tasks: rows.map(taskOf),
    members,
    link: { appUrl: url, webUrl: url },
    capabilities: { create: true, comments: "link" },
    views: [],
    defaultView: null,
  };
};
