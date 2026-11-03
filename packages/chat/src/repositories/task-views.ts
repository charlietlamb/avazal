import { orgScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatTaskView } from "@avazal/db/schema";
import type { Session } from "@avazal/schema/principal";
import { DEFAULT_TASK_VIEW, TaskView } from "@avazal/schema/tasks";
import { and, eq } from "drizzle-orm";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";

export const TaskViews = sealedTable(chatTaskView, {
  scope: ["organizationId", orgScope],
  rowId: ["userId", "sourceKey"],
  cells: { view: Schema.Unknown },
});

const decodeView = Schema.decodeUnknownOption(TaskView);
const encodeView = Schema.encodeSync(TaskView);

export interface TaskViewStoreShape {
  readonly get: (
    session: Session,
    sourceKey: string
  ) => Effect.Effect<TaskView>;
  readonly set: (
    session: Session,
    sourceKey: string,
    view: TaskView
  ) => Effect.Effect<TaskView>;
}

export class TaskViewStore extends Context.Tag("@avazal/chat/TaskViewStore")<
  TaskViewStore,
  TaskViewStoreShape
>() {}

export const TaskViewStoreLive = Layer.effect(
  TaskViewStore,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const owned = (session: Session, sourceKey: string) =>
      and(
        eq(chatTaskView.userId, session.userId),
        eq(chatTaskView.organizationId, session.organizationId),
        eq(chatTaskView.sourceKey, sourceKey)
      );

    const get = (session: Session, sourceKey: string) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db.select().from(chatTaskView).where(owned(session, sourceKey))
        );
        const [row] = yield* sealed.open(TaskViews, rows);
        return Option.getOrElse(decodeView(row?.view), () => DEFAULT_TASK_VIEW);
      }).pipe(
        Effect.withSpan("TaskViewStore.get"),
        Effect.annotateLogs({ userId: session.userId, sourceKey })
      );

    const set = (session: Session, sourceKey: string, view: TaskView) =>
      Effect.gen(function* () {
        const [row] = yield* sealed.seal(TaskViews, [
          {
            userId: session.userId,
            organizationId: session.organizationId,
            sourceKey,
            view: encodeView(view),
            updatedAt: new Date(yield* Clock.currentTimeMillis),
          },
        ]);
        if (row !== undefined) {
          yield* Effect.promise(() =>
            db
              .insert(chatTaskView)
              .values(row)
              .onConflictDoUpdate({
                target: [
                  chatTaskView.userId,
                  chatTaskView.organizationId,
                  chatTaskView.sourceKey,
                ],
                set: row,
              })
          );
        }
        return view;
      }).pipe(
        Effect.withSpan("TaskViewStore.set"),
        Effect.annotateLogs({ userId: session.userId, sourceKey })
      );

    return TaskViewStore.of({ get, set });
  })
);
