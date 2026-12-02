import {
  canManageField,
  isSlackTextColumn,
  isSyncedToSlack,
  slackFieldOf,
  type TodoField,
  taskFieldOf,
} from "@avazal/chat/domain/tasks/todo-field";
import { TodoFieldValues } from "@avazal/chat/repositories/tasks/todo-field-values";
import { TodoFields } from "@avazal/chat/repositories/tasks/todo-fields";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import type { Session } from "@avazal/schema/principal";
import type { FieldSync, TaskField } from "@avazal/schema/tasks/tasks";
import {
  FieldForbidden,
  FieldNotFound,
  SlackColumnNotFound,
  SlackSyncUnavailable,
  type TaskListKey,
  type TodoFieldPatch,
  todoFieldKey,
} from "@avazal/schema/tasks/todo-fields";
import { Effect, Option } from "effect";
import { type ListPath, makeTodoLists } from "./todo-lists";

const COPY_CHUNK = 10;
const COPY_CONCURRENCY = 4;

const slackColumn = (fields: readonly TaskField[], columnId: string) => {
  const column = fields.find((field) => field.id === columnId);
  return column !== undefined && isSlackTextColumn(column)
    ? Effect.succeed(column)
    : Effect.fail(new SlackColumnNotFound());
};

const syncAfter = (
  previous: FieldSync | null,
  pending: number,
  copied: number,
  tried: number
): FieldSync | null => {
  const left = pending - copied;
  if (left === 0) {
    return null;
  }
  const total = Math.max(previous?.total ?? 0, pending);
  return {
    state: copied < tried ? "partial" : "copying",
    done: total - left,
    total,
  };
};

export const makeSlackFieldSync = Effect.gen(function* () {
  const lists = yield* makeTodoLists;
  const surfaces = yield* ChatSurfaces;
  const fields = yield* TodoFields;
  const values = yield* TodoFieldValues;

  const linkedTo = (key: TaskListKey, columnId: string) =>
    Effect.map(fields.list(key), (listed) =>
      listed.find(
        (field): field is TodoField =>
          field.slackColumnId === columnId && isSyncedToSlack(field)
      )
    );

  const convert = (
    member: Session,
    path: ListPath,
    id: string,
    columnId: string | undefined
  ) =>
    Effect.gen(function* () {
      const { key, actor, source } = yield* lists.list(member, path, true);
      const field = (yield* fields.list(key)).find(
        (candidate) => candidate.id === id
      );
      if (field === undefined) {
        return yield* new FieldNotFound();
      }
      if (!canManageField(field, actor)) {
        return yield* new FieldForbidden();
      }
      if (field.type._tag !== "Text") {
        return yield* new SlackSyncUnavailable({ reason: "type_unproven" });
      }
      const column = yield* slackColumn(
        source.fields,
        field.slackColumnId ?? columnId ?? ""
      );
      const fieldKey = todoFieldKey(id);
      const tasks = yield* lists.valued(
        member,
        path,
        source.sourceWorkspaceId,
        source.tasks
      );
      const pending = tasks.flatMap((task) => {
        const value = task.values[fieldKey];
        return task.work === undefined || value === undefined
          ? []
          : [{ itemId: task.id, workItemId: task.work.id, value }];
      });
      const batch = pending.slice(0, COPY_CHUNK);
      const copied = yield* Effect.forEach(
        batch,
        ({ itemId, workItemId, value }) =>
          surfaces
            .updateTask(member, path.conversationId, path.fileId, itemId, {
              fieldId: column.id,
              value,
            })
            .pipe(
              Effect.asVoid,
              Effect.catchIf(
                (error) =>
                  error._tag === "Rejected" && error.outcome === "delivered",
                () => Effect.void
              ),
              Effect.as(workItemId),
              Effect.option
            ),
        { concurrency: COPY_CONCURRENCY }
      ).pipe(Effect.map((results) => results.flatMap(Option.toArray)));
      yield* values.clear(key.organizationId, id, copied);
      const sync = syncAfter(
        field.sync,
        pending.length,
        copied.length,
        batch.length
      );
      const saved = yield* fields.setSlack(key, id, column.id, sync);
      return sync === null
        ? slackFieldOf(column, saved, actor)
        : taskFieldOf(saved, actor);
    }).pipe(
      Effect.withSpan("SlackFieldSync.convert"),
      Effect.annotateLogs({ fieldId: id })
    );

  const rename = (
    member: Session,
    path: ListPath,
    columnId: string,
    patch: TodoFieldPatch
  ) =>
    Effect.gen(function* () {
      if (patch.type !== undefined) {
        return yield* new SlackSyncUnavailable({ reason: "type_unproven" });
      }
      const { key, actor, source } = yield* lists.list(member, path, true);
      const column = yield* slackColumn(source.fields, columnId);
      const linked = yield* linkedTo(key, columnId);
      const name = patch.name ?? column.name;
      const saved =
        linked === undefined || name === linked.name
          ? linked
          : yield* fields.update(
              key,
              actor,
              linked.id,
              { name },
              source.fields.filter((field) => field.id !== columnId)
            );
      return slackFieldOf({ ...column, name }, saved, actor);
    }).pipe(
      Effect.withSpan("SlackFieldSync.rename"),
      Effect.annotateLogs({ columnId })
    );

  const remove = (member: Session, path: ListPath, columnId: string) =>
    Effect.gen(function* () {
      const { key, actor } = yield* lists.list(member, path, true);
      const linked = yield* linkedTo(key, columnId);
      if (!canManageField(linked, actor)) {
        return yield* new FieldForbidden();
      }
      if (linked !== undefined) {
        yield* fields.remove(key, actor, linked.id);
      }
    }).pipe(
      Effect.withSpan("SlackFieldSync.remove"),
      Effect.annotateLogs({ columnId })
    );

  return { convert, remove, rename };
});
