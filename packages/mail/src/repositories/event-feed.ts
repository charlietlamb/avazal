import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailAccount, mailEvent, mailOutbox } from "@avazal/db/schema";
import type { StoredMailEvent } from "@avazal/schema/mail";
import { OutboxId, SendFailure } from "@avazal/schema/outbox";
import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { MailStoreShape } from "./mail-store";
import { MailOutbox } from "./sealed-tables";

const FailedOutboxEvent = Schema.Struct(
  {
    _tag: Schema.Literal("outbox.updated"),
    outboxId: OutboxId,
    status: Schema.Literal("failed"),
  },
  Schema.Record({ key: Schema.String, value: Schema.Unknown })
);
const failedOutboxEvent = Schema.decodeUnknownOption(FailedOutboxEvent);
const encodeFailure = Schema.encodeSync(SendFailure);

export const makeEventFeed = Effect.gen(function* () {
  const db = yield* Database;
  const tables = yield* SealedTables;

  const outboxErrors = (accountId: string, outboxIds: readonly string[]) =>
    Effect.promise(() =>
      db
        .select({
          id: mailOutbox.id,
          accountId: mailOutbox.accountId,
          lastError: mailOutbox.lastError,
        })
        .from(mailOutbox)
        .where(
          and(
            eq(mailOutbox.accountId, accountId),
            inArray(mailOutbox.id, [...outboxIds])
          )
        )
    ).pipe(
      Effect.flatMap((rows) => tables.open(MailOutbox, rows)),
      Effect.map((rows) => new Map(rows.map((row) => [row.id, row.lastError])))
    );

  const withOutboxErrors = (
    accountId: string,
    events: readonly StoredMailEvent[]
  ) =>
    Effect.gen(function* () {
      const failed = events.flatMap((event) =>
        Option.toArray(failedOutboxEvent(event.payload))
      );
      if (failed.length === 0) {
        return events;
      }
      const errors = yield* outboxErrors(
        accountId,
        failed.map((event) => event.outboxId)
      );
      return events.map((event) =>
        Option.match(failedOutboxEvent(event.payload), {
          onNone: () => event,
          onSome: (payload) => {
            const error = errors.get(payload.outboxId);
            return error === undefined || error === null
              ? event
              : {
                  ...event,
                  payload: { ...payload, error: encodeFailure(error) },
                };
          },
        })
      );
    });

  return {
    eventsAfter: (viewer, accountId, after, limit) =>
      Effect.gen(function* () {
        const [owner] = yield* Effect.promise(() =>
          db
            .select({ id: mailAccount.id })
            .from(mailAccount)
            .where(
              and(
                eq(mailAccount.id, accountId),
                eq(mailAccount.organizationId, viewer.organizationId),
                eq(mailAccount.userId, viewer.userId)
              )
            )
        );
        if (!owner) {
          return;
        }
        const events = yield* Effect.promise(() =>
          db
            .select({
              seq: mailEvent.seq,
              type: mailEvent.type,
              payload: mailEvent.payload,
              createdAt: mailEvent.createdAt,
            })
            .from(mailEvent)
            .where(
              and(eq(mailEvent.accountId, accountId), gt(mailEvent.seq, after))
            )
            .orderBy(asc(mailEvent.seq))
            .limit(limit)
        );
        return yield* withOutboxErrors(accountId, events);
      }).pipe(
        Effect.withSpan("MailStore.eventsAfter"),
        Effect.annotateLogs({ accountId })
      ),
    pruneEvents: (createdBefore) =>
      Effect.promise(() =>
        db.delete(mailEvent).where(lt(mailEvent.createdAt, createdBefore))
      ).pipe(Effect.asVoid, Effect.withSpan("MailStore.pruneEvents")),
  } satisfies Pick<MailStoreShape, "eventsAfter" | "pruneEvents">;
});
