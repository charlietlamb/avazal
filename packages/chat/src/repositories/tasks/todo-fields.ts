import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { todoField, todoFieldValue, todoViewField } from "@avazal/db/schema";
import { isUniqueViolation } from "@avazal/db-client/unique-violation";
import type { FieldSync, TaskField } from "@avazal/schema/tasks/tasks";
import {
  AgentFieldExists,
  FieldForbidden,
  FieldNameTaken,
  FieldNotFound,
  FieldTypeLocked,
  type NewTodoField,
  type TaskListKey,
  type TodoFieldPatch,
  type TodoFieldVisibility,
  todoFieldType,
} from "@avazal/schema/tasks/todo-fields";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { Clock, Context, Effect, Layer } from "effect";
import {
  canManageField,
  type FieldActor,
  isSyncedToSlack,
  nameTaken,
  type TodoField,
  type TodoFieldDefinition,
} from "../../domain/tasks/todo-field";
import { TodoFieldRows } from "../sealing/sealed-tables";

export interface TodoFieldsShape {
  readonly create: (
    list: TaskListKey,
    actorId: string,
    input: NewTodoField,
    sourceFields: readonly TaskField[]
  ) => Effect.Effect<TodoField, FieldNameTaken | AgentFieldExists>;
  readonly list: (list: TaskListKey) => Effect.Effect<readonly TodoField[]>;
  readonly remove: (
    list: TaskListKey,
    actor: FieldActor,
    id: string
  ) => Effect.Effect<void, FieldNotFound | FieldForbidden>;
  readonly setSlack: (
    list: TaskListKey,
    id: string,
    columnId: string,
    sync: FieldSync | null
  ) => Effect.Effect<TodoField, FieldNotFound>;
  readonly setViews: (
    list: TaskListKey,
    id: string,
    views: readonly TodoFieldVisibility[]
  ) => Effect.Effect<TodoField, FieldNotFound>;
  readonly update: (
    list: TaskListKey,
    actor: FieldActor,
    id: string,
    patch: TodoFieldPatch,
    sourceFields: readonly TaskField[]
  ) => Effect.Effect<
    TodoField,
    | FieldNotFound
    | FieldNameTaken
    | FieldTypeLocked
    | FieldForbidden
    | AgentFieldExists
  >;
}

export class TodoFields extends Context.Tag("@avazal/chat/TodoFields")<
  TodoFields,
  TodoFieldsShape
>() {}

export const TodoFieldsLive = Layer.effect(
  TodoFields,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const inList = (list: TaskListKey) =>
      and(
        eq(todoField.organizationId, list.organizationId),
        eq(todoField.sourceProvider, list.sourceProvider),
        eq(todoField.sourceWorkspaceId, list.sourceWorkspaceId),
        eq(todoField.sourceListId, list.sourceListId)
      );

    const write = <A>(run: () => Promise<A>) =>
      Effect.tryPromise({ try: run, catch: (error) => error }).pipe(
        Effect.catchAll((error) =>
          isUniqueViolation(error)
            ? Effect.fail(new AgentFieldExists())
            : Effect.die(error)
        )
      );

    const sealDefinition = (
      organizationId: string,
      id: string,
      definition: TodoFieldDefinition
    ) =>
      Effect.flatMap(
        sealed.seal(TodoFieldRows, [{ id, organizationId, definition }]),
        ([row]) =>
          row === undefined
            ? Effect.dieMessage("Field definition did not seal")
            : Effect.succeed(row.definition)
      );

    const list = (key: TaskListKey) =>
      Effect.gen(function* () {
        const rows = yield* sealed.open(
          TodoFieldRows,
          yield* Effect.promise(() =>
            db
              .select()
              .from(todoField)
              .where(inList(key))
              .orderBy(asc(todoField.createdAt), asc(todoField.id))
          )
        );
        const views =
          rows.length === 0
            ? []
            : yield* Effect.promise(() =>
                db
                  .select()
                  .from(todoViewField)
                  .where(
                    inArray(
                      todoViewField.fieldId,
                      rows.map((row) => row.id)
                    )
                  )
              );
        return rows.map(
          (row): TodoField => ({
            id: row.id,
            name: row.definition.name,
            type: row.definition.type,
            createdByUserId: row.createdByUserId,
            afterFieldId: row.afterFieldId,
            defaultVisible: row.defaultVisible,
            slackColumnId: row.slackColumnId,
            sync: row.sync,
            views: Object.fromEntries(
              views
                .filter((view) => view.fieldId === row.id)
                .map((view) => [view.viewId, view.visible])
            ),
          })
        );
      }).pipe(Effect.withSpan("TodoFields.list"));

    const find = (key: TaskListKey, id: string) =>
      Effect.flatMap(list(key), (fields) => {
        const field = fields.find((candidate) => candidate.id === id);
        return field === undefined
          ? Effect.fail(new FieldNotFound())
          : Effect.succeed(field);
      });

    const ensureName = (
      name: string,
      fields: readonly TodoField[],
      sourceFields: readonly TaskField[],
      except?: string
    ) =>
      nameTaken(
        name,
        [...sourceFields, ...fields.filter((field) => !isSyncedToSlack(field))],
        except
      )
        ? Effect.fail(new FieldNameTaken({ name }))
        : Effect.void;

    const create: TodoFieldsShape["create"] = (
      key,
      actorId,
      input,
      sourceFields
    ) =>
      Effect.gen(function* () {
        yield* ensureName(input.name, yield* list(key), sourceFields);
        const id = yield* Effect.sync(() => crypto.randomUUID());
        const type = todoFieldType(input);
        const now = new Date(yield* Clock.currentTimeMillis);
        const definition = yield* sealDefinition(key.organizationId, id, {
          name: input.name,
          type,
        });
        yield* write(() =>
          db.transaction(async (tx) => {
            await tx.insert(todoField).values({
              ...key,
              id,
              definition,
              agent: type._tag === "Agent",
              defaultVisible: input.showIn === "all",
              afterFieldId: sourceFields.at(-1)?.id ?? null,
              createdByUserId: actorId,
              createdAt: now,
              updatedAt: now,
            });
            if (input.showIn !== "all") {
              await tx.insert(todoViewField).values(
                input.showIn.map((viewId) => ({
                  fieldId: id,
                  viewId,
                  organizationId: key.organizationId,
                  visible: true,
                }))
              );
            }
          })
        );
        return yield* Effect.orDie(find(key, id));
      }).pipe(
        Effect.withSpan("TodoFields.create"),
        Effect.annotateLogs({ kind: input.kind })
      );

    const hasValues = (id: string) =>
      Effect.map(
        Effect.promise(() =>
          db
            .select({ found: sql`1` })
            .from(todoFieldValue)
            .where(eq(todoFieldValue.fieldId, id))
            .limit(1)
        ),
        (rows) => rows.length > 0
      );

    const update: TodoFieldsShape["update"] = (
      key,
      actor,
      id,
      patch,
      sourceFields
    ) =>
      Effect.gen(function* () {
        const fields = yield* list(key);
        const field = fields.find((candidate) => candidate.id === id);
        if (field === undefined) {
          return yield* new FieldNotFound();
        }
        const name = patch.name ?? field.name;
        const type = patch.type ?? field.type;
        if (type._tag !== field.type._tag) {
          if (!canManageField(field, actor)) {
            return yield* new FieldForbidden();
          }
          if (yield* hasValues(id)) {
            return yield* new FieldTypeLocked();
          }
        }
        yield* ensureName(name, fields, sourceFields, id);
        const definition = yield* sealDefinition(key.organizationId, id, {
          name,
          type,
        });
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* write(() =>
          db
            .update(todoField)
            .set({
              definition,
              agent: type._tag === "Agent",
              defaultVisible: patch.defaultVisible ?? field.defaultVisible,
              updatedAt: now,
            })
            .where(and(inList(key), eq(todoField.id, id)))
        );
        return yield* Effect.orDie(find(key, id));
      }).pipe(Effect.withSpan("TodoFields.update"));

    const remove: TodoFieldsShape["remove"] = (key, actor, id) =>
      Effect.gen(function* () {
        const field = yield* find(key, id);
        if (!canManageField(field, actor)) {
          return yield* new FieldForbidden();
        }
        yield* Effect.promise(() =>
          db.delete(todoField).where(and(inList(key), eq(todoField.id, id)))
        );
      }).pipe(Effect.withSpan("TodoFields.remove"));

    const setViews: TodoFieldsShape["setViews"] = (key, id, views) =>
      Effect.gen(function* () {
        yield* find(key, id);
        if (views.length > 0) {
          yield* Effect.promise(() =>
            db
              .insert(todoViewField)
              .values(
                views.map((view) => ({
                  ...view,
                  fieldId: id,
                  organizationId: key.organizationId,
                }))
              )
              .onConflictDoUpdate({
                target: [todoViewField.fieldId, todoViewField.viewId],
                set: { visible: sql`excluded.visible` },
              })
          );
        }
        return yield* Effect.orDie(find(key, id));
      }).pipe(Effect.withSpan("TodoFields.setViews"));

    const setSlack: TodoFieldsShape["setSlack"] = (key, id, columnId, sync) =>
      Effect.gen(function* () {
        yield* find(key, id);
        const now = new Date(yield* Clock.currentTimeMillis);
        yield* Effect.promise(() =>
          db
            .update(todoField)
            .set({
              slackColumnId: sql`coalesce(${todoField.slackColumnId}, ${columnId})`,
              sync,
              updatedAt: now,
            })
            .where(and(inList(key), eq(todoField.id, id)))
        );
        return yield* Effect.orDie(find(key, id));
      }).pipe(Effect.withSpan("TodoFields.setSlack"));

    return TodoFields.of({ list, create, update, remove, setSlack, setViews });
  })
);
