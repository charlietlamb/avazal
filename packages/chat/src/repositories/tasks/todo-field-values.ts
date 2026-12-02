import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { todoFieldValue } from "@avazal/db/schema";
import { type FieldValue, valueFits } from "@avazal/schema/tasks/tasks";
import { FieldReadOnly, todoFieldKey } from "@avazal/schema/tasks/todo-fields";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { and, eq, inArray } from "drizzle-orm";
import { Clock, Context, Effect, Layer } from "effect";
import { Rejected } from "../../domain/errors";
import type { TodoField, TodoValues } from "../../domain/tasks/todo-field";
import { TodoFieldValueRows } from "../sealing/sealed-tables";

export interface TodoFieldValuesShape {
  readonly clear: (
    organizationId: string,
    fieldId: string,
    workItemIds: readonly WorkItemId[]
  ) => Effect.Effect<void>;
  readonly read: (
    organizationId: string,
    workItemIds: readonly WorkItemId[]
  ) => Effect.Effect<TodoValues>;
  readonly write: (
    organizationId: string,
    actorId: string,
    field: TodoField,
    workItemId: WorkItemId,
    value: FieldValue
  ) => Effect.Effect<void, FieldReadOnly | Rejected>;
}

export class TodoFieldValues extends Context.Tag(
  "@avazal/chat/TodoFieldValues"
)<TodoFieldValues, TodoFieldValuesShape>() {}

const writable = (field: TodoField, value: FieldValue) => {
  if (field.type._tag === "Agent" || value._tag === "Agent") {
    return Effect.fail(new FieldReadOnly());
  }
  return valueFits(field.type, value)
    ? Effect.succeed(value)
    : Effect.fail(
        new Rejected({ reason: `${field.name} can't hold that value` })
      );
};

export const TodoFieldValuesLive = Layer.effect(
  TodoFieldValues,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const read: TodoFieldValuesShape["read"] = (organizationId, workItemIds) =>
      Effect.gen(function* () {
        const rows =
          workItemIds.length === 0
            ? []
            : yield* sealed.open(
                TodoFieldValueRows,
                yield* Effect.promise(() =>
                  db
                    .select()
                    .from(todoFieldValue)
                    .where(
                      and(
                        eq(todoFieldValue.organizationId, organizationId),
                        inArray(todoFieldValue.workItemId, [...workItemIds])
                      )
                    )
                )
              );
        const values = new Map<WorkItemId, Record<string, FieldValue>>();
        for (const row of rows) {
          values.set(row.workItemId, {
            ...values.get(row.workItemId),
            [todoFieldKey(row.fieldId)]: row.value,
          });
        }
        return values;
      }).pipe(
        Effect.withSpan("TodoFieldValues.read"),
        Effect.annotateLogs({ items: workItemIds.length })
      );

    const write: TodoFieldValuesShape["write"] = (
      organizationId,
      actorId,
      field,
      workItemId,
      value
    ) =>
      Effect.gen(function* () {
        const input = yield* writable(field, value);
        const key = and(
          eq(todoFieldValue.fieldId, field.id),
          eq(todoFieldValue.workItemId, workItemId),
          eq(todoFieldValue.organizationId, organizationId)
        );
        if (input._tag === "Empty") {
          yield* Effect.promise(() => db.delete(todoFieldValue).where(key));
          return;
        }
        const [row] = yield* sealed.seal(TodoFieldValueRows, [
          {
            fieldId: field.id,
            workItemId,
            organizationId,
            value: input,
            updatedByUserId: actorId,
            updatedAt: new Date(yield* Clock.currentTimeMillis),
          },
        ]);
        if (row !== undefined) {
          yield* Effect.promise(() =>
            db
              .insert(todoFieldValue)
              .values(row)
              .onConflictDoUpdate({
                target: [todoFieldValue.fieldId, todoFieldValue.workItemId],
                set: row,
              })
          );
        }
      }).pipe(
        Effect.withSpan("TodoFieldValues.write"),
        Effect.annotateLogs({ fieldId: field.id, workItemId })
      );

    const clear: TodoFieldValuesShape["clear"] = (
      organizationId,
      fieldId,
      workItemIds
    ) =>
      workItemIds.length === 0
        ? Effect.void
        : Effect.promise(() =>
            db
              .delete(todoFieldValue)
              .where(
                and(
                  eq(todoFieldValue.organizationId, organizationId),
                  eq(todoFieldValue.fieldId, fieldId),
                  inArray(todoFieldValue.workItemId, [...workItemIds])
                )
              )
          ).pipe(
            Effect.asVoid,
            Effect.withSpan("TodoFieldValues.clear"),
            Effect.annotateLogs({ fieldId, items: workItemIds.length })
          );

    return TodoFieldValues.of({ clear, read, write });
  })
);
