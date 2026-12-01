import {
  mergeTodoFields,
  withTodoValues,
} from "@avazal/chat/domain/tasks/todo-field-merge";
import { TodoFieldValues } from "@avazal/chat/repositories/tasks/todo-field-values";
import { TodoFields } from "@avazal/chat/repositories/tasks/todo-fields";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import { WriteNotFound } from "@avazal/chat-sync/services/writes/write-context";
import { Database } from "@avazal/db/client";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import type { FieldValue, Task, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  FieldNotFound,
  type TaskListKey,
  taskListKey,
} from "@avazal/schema/tasks/todo-fields";
import { Effect } from "effect";
import { workItemsStore } from "../work-items-store";

export interface ListPath {
  readonly conversationId: ConversationId;
  readonly fileId: ExternalId;
}

type Source = TaskSource & { readonly sourceWorkspaceId?: string };

const keyOf = (member: Session, path: ListPath, sourceWorkspaceId: string) =>
  taskListKey(
    member.organizationId,
    {
      _tag: "SlackList",
      conversationId: path.conversationId,
      fileId: path.fileId,
    },
    sourceWorkspaceId
  );

export const makeTodoLists = Effect.gen(function* () {
  const surfaces = yield* ChatSurfaces;
  const fields = yield* TodoFields;
  const values = yield* TodoFieldValues;
  const workItems = workItemsStore(yield* Database);

  const load = (key: TaskListKey, tasks: readonly Task[]) =>
    Effect.gen(function* () {
      const attached = yield* workItems.attach(key, tasks);
      const listed = yield* fields.list(key);
      const read =
        listed.length === 0
          ? new Map()
          : yield* values.read(
              key.organizationId,
              attached.flatMap((task) => (task.work ? [task.work.id] : []))
            );
      return { tasks: attached, fields: listed, values: read };
    });

  const valuedIn = (key: TaskListKey, tasks: readonly Task[]) =>
    Effect.map(load(key, tasks), (loaded) =>
      withTodoValues(loaded.tasks, loaded.values)
    );

  const valued = (
    member: Session,
    path: ListPath,
    sourceWorkspaceId: string | undefined,
    tasks: readonly Task[]
  ) =>
    sourceWorkspaceId === undefined
      ? Effect.succeed(tasks)
      : valuedIn(keyOf(member, path, sourceWorkspaceId), tasks);

  const merged = (member: Session, path: ListPath, source: Source) =>
    source.sourceWorkspaceId === undefined
      ? Effect.succeed(source)
      : Effect.map(
          load(keyOf(member, path, source.sourceWorkspaceId), source.tasks),
          (loaded) =>
            mergeTodoFields(
              { ...source, tasks: loaded.tasks },
              loaded.fields,
              loaded.values,
              member.userId
            )
        );

  const list = (member: Session, path: ListPath) =>
    Effect.gen(function* () {
      const source = yield* surfaces.tasks(
        member,
        path.conversationId,
        path.fileId,
        { recent: true }
      );
      if (source.sourceWorkspaceId === undefined) {
        return yield* new WriteNotFound();
      }
      return {
        key: keyOf(member, path, source.sourceWorkspaceId),
        source,
      };
    });

  const writeValue = (
    member: Session,
    path: ListPath & { readonly itemId: ExternalId },
    fieldId: string,
    value: FieldValue
  ) =>
    Effect.gen(function* () {
      const { key, source } = yield* list(member, path);
      const task = source.tasks.find(
        (candidate) => candidate.id === path.itemId
      );
      if (task === undefined) {
        return yield* new WriteNotFound();
      }
      const field = (yield* fields.list(key)).find(
        (candidate) => candidate.id === fieldId
      );
      if (field === undefined) {
        return yield* new FieldNotFound();
      }
      const [attached] = yield* workItems.attach(key, [task]);
      if (attached?.work === undefined) {
        return yield* new WriteNotFound();
      }
      yield* values.write(
        key.organizationId,
        member.userId,
        field,
        attached.work.id,
        value
      );
      const [written] = yield* valuedIn(key, [task]);
      return written ?? attached;
    }).pipe(Effect.withSpan("TodoLists.writeValue"));

  return { list, merged, valued, writeValue };
});
