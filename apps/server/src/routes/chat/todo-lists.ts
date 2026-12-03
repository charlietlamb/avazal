import { withClaims } from "@avazal/chat/domain/tasks/agent-claim";
import type {
  FieldActor,
  TodoField,
} from "@avazal/chat/domain/tasks/todo-field";
import {
  mergeTodoFields,
  withTodoValues,
} from "@avazal/chat/domain/tasks/todo-field-merge";
import { AgentClaims } from "@avazal/chat/repositories/tasks/agent-claims";
import { TodoFieldValues } from "@avazal/chat/repositories/tasks/todo-field-values";
import { TodoFields } from "@avazal/chat/repositories/tasks/todo-fields";
import { ChatSurfaces } from "@avazal/chat-sync/services/surfaces/chat-surfaces";
import {
  type WriteError,
  WriteNotFound,
} from "@avazal/chat-sync/services/writes/write-context";
import { Database } from "@avazal/db/client";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { Session } from "@avazal/schema/principal";
import {
  type FieldValue,
  startedUpdate,
  type Task,
  type TaskField,
  type TaskSource,
  taskTitle,
} from "@avazal/schema/tasks/tasks";
import {
  FieldNotFound,
  type TaskListKey,
  taskListKey,
  todoFieldKey,
} from "@avazal/schema/tasks/todo-fields";
import { Clock, Effect } from "effect";
import { workItemsStore } from "../work-items-store";

export interface ListPath {
  readonly conversationId: ConversationId;
  readonly fileId: ExternalId;
}

export type ItemPath = ListPath & { readonly itemId: ExternalId };

type Source = TaskSource & {
  readonly listOwner?: boolean;
  readonly sourceWorkspaceId?: string;
};

const actorOf = (member: Session, source: Source): FieldActor => ({
  userId: member.userId,
  listOwner: source.listOwner === true,
});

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

export const agentFieldOf = (fields: readonly TodoField[]) =>
  fields.find((field) => field.type._tag === "Agent");

export const makeTodoLists = Effect.gen(function* () {
  const surfaces = yield* ChatSurfaces;
  const fields = yield* TodoFields;
  const values = yield* TodoFieldValues;
  const claims = yield* AgentClaims;
  const workItems = workItemsStore(yield* Database);

  const load = (
    key: TaskListKey,
    tasks: readonly Task[],
    sourceFields: Effect.Effect<readonly TaskField[], WriteError>
  ) =>
    Effect.gen(function* () {
      const attached = yield* workItems.attach(key, tasks);
      const listed = yield* fields.list(key);
      if (listed.length === 0) {
        return { tasks: attached, fields: listed, values: new Map() };
      }
      const ids = attached.flatMap((task) => (task.work ? [task.work.id] : []));
      const read = yield* values.read(key.organizationId, ids);
      const agent = agentFieldOf(listed);
      if (agent === undefined) {
        return { tasks: attached, fields: listed, values: read };
      }
      const claimed = yield* claims.read(key.organizationId, ids);
      return {
        tasks: attached,
        fields: listed,
        values:
          claimed.claims.size === 0
            ? read
            : withClaims(
                read,
                attached,
                yield* sourceFields,
                todoFieldKey(agent.id),
                claimed,
                new Date(yield* Clock.currentTimeMillis)
              ),
      };
    });

  const valuedIn = (
    key: TaskListKey,
    tasks: readonly Task[],
    sourceFields: Effect.Effect<readonly TaskField[], WriteError>
  ) =>
    Effect.map(load(key, tasks, sourceFields), (loaded) =>
      withTodoValues(loaded.tasks, loaded.values)
    );

  const fieldsAt = (member: Session, path: ListPath) =>
    Effect.map(
      surfaces.tasks(member, path.conversationId, path.fileId, {
        recent: true,
      }),
      (source) => source.fields
    );

  const valued = (
    member: Session,
    path: ListPath,
    sourceWorkspaceId: string | undefined,
    tasks: readonly Task[]
  ) =>
    sourceWorkspaceId === undefined
      ? Effect.succeed(tasks)
      : valuedIn(
          keyOf(member, path, sourceWorkspaceId),
          tasks,
          fieldsAt(member, path)
        );

  const merged = (member: Session, path: ListPath, source: Source) =>
    source.sourceWorkspaceId === undefined
      ? Effect.succeed(source)
      : Effect.map(
          load(
            keyOf(member, path, source.sourceWorkspaceId),
            source.tasks,
            Effect.succeed(source.fields)
          ),
          (loaded) =>
            mergeTodoFields(
              { ...source, tasks: loaded.tasks },
              loaded.fields,
              loaded.values,
              actorOf(member, source)
            )
        );

  const list = (member: Session, path: ListPath, fresh = false) =>
    Effect.gen(function* () {
      const source = yield* surfaces.tasks(
        member,
        path.conversationId,
        path.fileId,
        { recent: !fresh }
      );
      if (source.sourceWorkspaceId === undefined) {
        return yield* new WriteNotFound();
      }
      return {
        key: keyOf(member, path, source.sourceWorkspaceId),
        actor: actorOf(member, source),
        source,
      };
    });

  const item = (member: Session, path: ItemPath) =>
    Effect.gen(function* () {
      const { key, source } = yield* list(member, path);
      const task = source.tasks.find(
        (candidate) => candidate.id === path.itemId
      );
      if (task === undefined) {
        return yield* new WriteNotFound();
      }
      const [attached] = yield* workItems.attach(key, [task]);
      if (attached?.work === undefined) {
        return yield* new WriteNotFound();
      }
      const rereadOf = (current: Task) =>
        valuedIn(key, [current], Effect.succeed(source.fields)).pipe(
          Effect.map(([written]) => written ?? attached)
        );
      const reread = rereadOf(task);
      const update = startedUpdate(source.fields, task);
      const started =
        update === undefined
          ? reread
          : surfaces
              .updateTask(
                member,
                path.conversationId,
                path.fileId,
                path.itemId,
                update
              )
              .pipe(
                Effect.flatMap(rereadOf),
                Effect.catchAll((error) =>
                  Effect.zipRight(
                    Effect.logWarning("Todo kept its status", error),
                    reread
                  )
                ),
                Effect.withSpan("TodoLists.started")
              );
      return {
        key,
        task: attached,
        title: taskTitle(source.fields, task),
        workItemId: attached.work.id,
        fields: yield* fields.list(key),
        reread,
        started,
      };
    });

  const writeValue = (
    member: Session,
    path: ItemPath,
    fieldId: string,
    value: FieldValue
  ) =>
    Effect.gen(function* () {
      const found = yield* item(member, path);
      const field = found.fields.find((candidate) => candidate.id === fieldId);
      if (field === undefined) {
        return yield* new FieldNotFound();
      }
      yield* values.write(
        found.key.organizationId,
        member.userId,
        field,
        found.workItemId,
        value
      );
      return yield* found.reread;
    }).pipe(Effect.withSpan("TodoLists.writeValue"));

  return { item, list, merged, valued, writeValue };
});
