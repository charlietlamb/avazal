import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { todoActivity, user } from "@avazal/db/schema";
import type { TodoActivityPage } from "@avazal/schema/tasks/todo-activity";
import { todoFieldKey } from "@avazal/schema/tasks/todo-fields";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";
import { Context, Effect, Layer } from "effect";
import { TodoActivityRows } from "../sealing/sealed-tables";

const PAGE = 50;

export interface TodoActivityShape {
  readonly page: (
    organizationId: string,
    workItemId: WorkItemId,
    cursor: string | undefined
  ) => Effect.Effect<TodoActivityPage>;
}

export class TodoActivity extends Context.Tag("@avazal/chat/TodoActivity")<
  TodoActivity,
  TodoActivityShape
>() {}

export const TodoActivityLive = Layer.effect(
  TodoActivity,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const page: TodoActivityShape["page"] = (
      organizationId,
      workItemId,
      cursor
    ) =>
      Effect.gen(function* () {
        const item = and(
          eq(todoActivity.organizationId, organizationId),
          eq(todoActivity.workItemId, workItemId)
        );
        const after =
          cursor === undefined
            ? undefined
            : sql`(${todoActivity.at}, ${todoActivity.id}) < (
                select ${todoActivity.at}, ${todoActivity.id} from ${todoActivity}
                where ${and(item, eq(todoActivity.id, cursor))}
              )`;
        const rows = yield* Effect.promise(() =>
          db
            .select({
              ...getTableColumns(todoActivity),
              actorName: user.name,
              actorImage: user.image,
            })
            .from(todoActivity)
            .leftJoin(user, eq(user.id, todoActivity.actorUserId))
            .where(and(item, after))
            .orderBy(desc(todoActivity.at), desc(todoActivity.id))
            .limit(PAGE + 1)
        );
        const shown = rows.slice(0, PAGE);
        const opened = yield* sealed.open(TodoActivityRows, shown);
        return {
          entries: opened.map((row) => ({
            id: row.id,
            at: row.at,
            actor:
              row.actorName === null
                ? null
                : { name: row.actorName, image: row.actorImage },
            fieldId: todoFieldKey(row.fieldId),
            ...row.change,
          })),
          nextCursor: rows.length > PAGE ? (shown.at(-1)?.id ?? null) : null,
        };
      }).pipe(
        Effect.withSpan("TodoActivity.page"),
        Effect.annotateLogs({ workItemId })
      );

    return TodoActivity.of({ page });
  })
);
