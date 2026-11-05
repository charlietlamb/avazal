import { createHash } from "node:crypto";
import { chatScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { chatOperation } from "@avazal/db/schema";
import {
  OPERATION_RETENTION_MS,
  OperationOutcome,
  type OperationReceipt,
  operationStartedAt,
} from "@avazal/schema/chat-operation-result";
import { and, eq, lt } from "drizzle-orm";
import {
  Cause,
  Clock,
  Context,
  Effect,
  Exit,
  Layer,
  Option,
  Schema,
} from "effect";
import { Rejected } from "../domain/errors";
import type { Viewer } from "./viewer";

const Record = Schema.Struct({
  action: Schema.String,
  fingerprint: Schema.String,
  outcome: OperationOutcome,
});
export const Operations = sealedTable(chatOperation, {
  scope: ["workspaceId", chatScope],
  rowId: ["accountId", "operationId"],
  cells: { record: Record },
});

const uncertain = (
  id: string,
  reason = "This change is awaiting confirmation. It will not be sent again automatically.",
  delivered = false
) =>
  new Rejected({
    reason,
    outcome: delivered ? "delivered" : "unknown",
    reconciliationId: id,
  });
const fingerprint = (action: string, command: unknown) =>
  createHash("sha256")
    .update(JSON.stringify({ action, command }))
    .digest("hex");

export class ChatOperations extends Context.Tag("@avazal/chat/ChatOperations")<
  ChatOperations,
  {
    readonly execute: <A, I>(
      viewer: Viewer,
      id: string,
      action: string,
      command: unknown,
      schema: Schema.Schema<A, I>,
      run: Effect.Effect<A, Rejected>
    ) => Effect.Effect<A, Rejected>;
    readonly receipt: (
      viewer: Viewer,
      id: string
    ) => Effect.Effect<Option.Option<OperationReceipt>>;
  }
>() {}

export const ChatOperationsLive = Layer.effect(
  ChatOperations,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const where = (viewer: Viewer, id: string) =>
      and(
        eq(chatOperation.accountId, viewer.accountId),
        eq(chatOperation.operationId, id)
      );
    const read = (viewer: Viewer, id: string) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db.select().from(chatOperation).where(where(viewer, id))
        );
        const opened = yield* sealed.open(
          Operations,
          rows.map((row) => ({ ...row, workspaceId: viewer.workspace.id }))
        );
        return Option.fromNullable(opened[0]);
      });
    const save = (viewer: Viewer, id: string, record: typeof Record.Type) =>
      Effect.gen(function* () {
        const rows = yield* sealed.seal(Operations, [
          {
            accountId: viewer.accountId,
            operationId: id,
            workspaceId: viewer.workspace.id,
            record,
          },
        ]);
        const row = rows[0];
        if (!row) {
          return yield* Effect.dieMessage("Operation record was not sealed");
        }
        yield* Effect.promise(() =>
          db
            .update(chatOperation)
            .set({ record: row.record })
            .where(where(viewer, id))
        );
      });
    const readReplay = <A, I>(
      viewer: Viewer,
      id: string,
      hash: string,
      schema: Schema.Schema<A, I>
    ) =>
      Effect.gen(function* () {
        const existing = yield* read(viewer, id);
        if (Option.isNone(existing)) {
          return yield* uncertain(id);
        }
        if (existing.value.record.fingerprint !== hash) {
          return yield* new Rejected({
            reason:
              "An earlier change is still awaiting confirmation. Check its result before submitting another change.",
            outcome: "unknown",
            reconciliationId: id,
          });
        }
        return yield* replay(id, existing.value.record.outcome, schema);
      });
    return ChatOperations.of({
      receipt: (viewer, id) =>
        read(viewer, id).pipe(
          Effect.map(
            Option.map((row) => ({ id, outcome: row.record.outcome }))
          ),
          Effect.withSpan("ChatOperations.receipt")
        ),
      execute: (viewer, id, action, command, schema, run) =>
        Effect.uninterruptibleMask((restore) =>
          Effect.gen(function* () {
            const hash = fingerprint(action, command);
            const record: typeof Record.Type = {
              action,
              fingerprint: hash,
              outcome: { _tag: "Pending" },
            };
            const now = yield* Clock.currentTimeMillis;
            if (!isCurrent(id, now)) {
              return yield* uncertain(
                id,
                "This operation has expired. Verify its result before starting a new change."
              );
            }
            yield* Effect.promise(() =>
              db
                .delete(chatOperation)
                .where(
                  and(
                    eq(chatOperation.accountId, viewer.accountId),
                    lt(
                      chatOperation.createdAt,
                      new Date(now - OPERATION_RETENTION_MS)
                    )
                  )
                )
            );

            const rows = yield* sealed.seal(Operations, [
              {
                accountId: viewer.accountId,
                operationId: id,
                organizationId: viewer.workspace.organizationId,
                workspaceId: viewer.workspace.id,
                createdAt: new Date(now),
                record,
              },
            ]);
            const inserted = yield* Effect.promise(() =>
              db
                .insert(chatOperation)
                .values(rows)
                .onConflictDoNothing()
                .returning({ id: chatOperation.operationId })
            );
            if (inserted.length === 0) {
              return yield* readReplay(viewer, id, hash, schema);
            }
            const exit = yield* restore(run).pipe(Effect.exit);
            if (Exit.isSuccess(exit)) {
              const value = yield* Schema.encode(schema)(exit.value).pipe(
                Effect.catchAllCause(
                  receiptLost(
                    uncertain(
                      id,
                      "The provider accepted this change, but its receipt could not be encoded. Refresh to confirm.",
                      true
                    )
                  )
                )
              );
              yield* save(viewer, id, {
                ...record,
                outcome: { _tag: "Succeeded", value },
              }).pipe(
                Effect.catchAllCause(
                  receiptLost(
                    uncertain(
                      id,
                      "The provider accepted this change, but its receipt could not be saved. Refresh to confirm.",
                      true
                    )
                  )
                )
              );
              return exit.value;
            }
            const error = yield* failureOf(id, exit.cause);
            const outcome = failedOutcome(error);
            yield* save(viewer, id, { ...record, outcome }).pipe(
              Effect.catchAllCause(receiptLost(uncertain(id)))
            );
            return yield* new Rejected({ ...error, reconciliationId: id });
          })
        ).pipe(
          Effect.withSpan("ChatOperations.execute"),
          Effect.annotateLogs({
            accountId: viewer.accountId,
            operationId: id,
            action,
          })
        ),
    });
  })
);

const replay = <A, I>(
  id: string,
  outcome: OperationOutcome,
  schema: Schema.Schema<A, I>
): Effect.Effect<A, Rejected> => {
  switch (outcome._tag) {
    case "Succeeded":
      return Schema.decodeUnknown(schema)(outcome.value).pipe(Effect.orDie);
    case "Rejected":
      return Effect.fail(
        new Rejected({
          reason: outcome.reason,
          reconnect: outcome.reconnect,
          recovery: outcome.recovery,
          reconciliationId: id,
        })
      );
    case "Unresolved":
      return Effect.fail(uncertain(id, outcome.reason, outcome.delivered));
    case "Pending":
      return Effect.fail(uncertain(id));
    default: {
      const unreachable: never = outcome;
      return unreachable;
    }
  }
};

const receiptLost =
  (error: Rejected) =>
  (cause: Cause.Cause<unknown>): Effect.Effect<never, Rejected> =>
    Effect.logError("chat operation receipt not saved", cause).pipe(
      Effect.zipRight(Effect.fail(error))
    );

const failureOf = (id: string, cause: Cause.Cause<Rejected>) =>
  Option.match(Cause.failureOption(cause), {
    onSome: Effect.succeed,
    onNone: () =>
      Effect.logError("chat operation ended without a rejection", cause).pipe(
        Effect.as(uncertain(id))
      ),
  });
const failedOutcome = (error: Rejected): OperationOutcome =>
  error.outcome === undefined
    ? {
        _tag: "Rejected",
        reason: error.reason,
        reconnect: error.reconnect,
        recovery: error.recovery,
      }
    : {
        _tag: "Unresolved",
        reason: error.reason,
        delivered: error.outcome === "delivered",
      };

const isCurrent = (id: string, now: number) => {
  const initiatedAt = operationStartedAt(id);
  return (
    Number.isFinite(initiatedAt) &&
    initiatedAt >= now - OPERATION_RETENTION_MS &&
    initiatedAt <= now + 300_000
  );
};
