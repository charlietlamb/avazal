import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { TaskChange } from "@avazal/schema/tasks/task-change";
import {
  type FieldValue,
  fieldWithRole,
  type Task,
  type TaskField,
} from "@avazal/schema/tasks/tasks";

export interface TaskRow {
  readonly assigneeIds: readonly string[];
  readonly commentCount: number;
  readonly creatorId: string | null;
  readonly done: boolean;
  readonly itemId: string;
  readonly status: string | null;
  readonly title: string;
  readonly updatedAt: Date;
}

const NEVER = new Date(0);

const valueIn = (task: Task, field: TaskField | undefined): FieldValue =>
  (field === undefined ? undefined : task.values[field.id]) ?? {
    _tag: "Empty",
  };

export const taskRowOf = (
  task: Task,
  fields: readonly TaskField[]
): TaskRow => {
  const title = valueIn(task, fieldWithRole(fields, "title"));
  const assignees = valueIn(task, fieldWithRole(fields, "assignee"));
  const done = valueIn(task, fieldWithRole(fields, "done"));
  const status = valueIn(task, fieldWithRole(fields, "status"));
  return {
    itemId: task.id,
    title: title._tag === "Text" ? plainText(title.rich) : "",
    assigneeIds: assignees._tag === "People" ? assignees.ids : [],
    creatorId: task.createdBy,
    status: status._tag === "Choices" ? (status.ids[0] ?? null) : null,
    done: done._tag === "Checkbox" && done.checked,
    commentCount: task.comments ?? 0,
    updatedAt: task.updatedAt ?? NEVER,
  };
};

const sameList = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((id, i) => id === right[i]);

const sameTaskRow = (left: TaskRow, right: TaskRow) =>
  left.itemId === right.itemId &&
  left.title === right.title &&
  left.creatorId === right.creatorId &&
  left.status === right.status &&
  left.done === right.done &&
  left.commentCount === right.commentCount &&
  left.updatedAt.getTime() === right.updatedAt.getTime() &&
  sameList(left.assigneeIds, right.assigneeIds);

export interface TaskRowsChange {
  readonly after: readonly TaskRow[];
  readonly before: readonly TaskRow[];
}

export const fresherRows = (
  stored: readonly TaskRow[],
  read: readonly TaskRow[]
) => {
  const known = new Map(stored.map((row) => [row.itemId, row]));
  return read.map((row) => {
    const kept = known.get(row.itemId);
    return kept !== undefined &&
      kept.updatedAt.getTime() > row.updatedAt.getTime()
      ? kept
      : row;
  });
};

export const taskRowsDiff = ({ before, after }: TaskRowsChange) => {
  const known = new Map(before.map((row) => [row.itemId, row]));
  const kept = new Set(after.map((row) => row.itemId));
  return {
    removed: before.map((row) => row.itemId).filter((id) => !kept.has(id)),
    written: after.filter((row) => {
      const previous = known.get(row.itemId);
      return previous === undefined || !sameTaskRow(previous, row);
    }),
  };
};

const changesOf = (
  before: TaskRow | undefined,
  after: TaskRow
): readonly { change: TaskChange; assigneeIds: readonly string[] }[] => {
  const added = after.assigneeIds.filter(
    (id) => !before?.assigneeIds.includes(id)
  );
  const assigned =
    added.length === 0
      ? []
      : [{ change: "assigned" as const, assigneeIds: added }];
  const others = (change: TaskChange) => [
    { change, assigneeIds: after.assigneeIds },
  ];
  if (before === undefined) {
    return assigned.length === 0 ? others("edited") : assigned;
  }
  if (!before.done && after.done) {
    return [...assigned, ...others("completed")];
  }
  if (before.status !== after.status && !after.done) {
    return [...assigned, ...others("status")];
  }
  if (after.commentCount > before.commentCount) {
    return [...assigned, ...others("commented")];
  }
  const edited =
    before.title !== after.title ||
    before.updatedAt.getTime() !== after.updatedAt.getTime() ||
    before.done !== after.done ||
    before.status !== after.status ||
    !sameList(before.assigneeIds, after.assigneeIds);
  return edited && assigned.length === 0 ? others("edited") : assigned;
};

export const taskChanges = (
  fileId: string,
  before: readonly TaskRow[],
  after: readonly TaskRow[],
  actorId: string | null
): readonly ChatFeedEvent[] => {
  const known = new Map(before.map((row) => [row.itemId, row]));
  return after.flatMap((row) =>
    changesOf(known.get(row.itemId), row).map(
      ({ change, assigneeIds }): ChatFeedEvent => ({
        _tag: "task.changed",
        fileId: ExternalId.make(fileId),
        itemId: ExternalId.make(row.itemId),
        change,
        actorId: actorId === null ? null : ExternalId.make(actorId),
        assigneeIds: assigneeIds.map((id) => ExternalId.make(id)),
        creatorId:
          row.creatorId === null ? null : ExternalId.make(row.creatorId),
      })
    )
  );
};
