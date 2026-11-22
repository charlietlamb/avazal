import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { mailAccount, mailEvent, mailOutbox } from "@avazal/db/schema";
import type { StoredMailEvent } from "@avazal/schema/mail/api/events";
import type { MailEvent } from "@avazal/schema/mail/events";
import { SendFailure } from "@avazal/schema/mail/sending/outbox";
import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { MailStoreShape } from "../mail-store";
import { MailOutbox } from "../sealing/sealed-tables";
import { ownedBy } from "../viewer";

type StoredEvent = Omit<StoredMailEvent, "payload"> & {
  readonly payload: typeof MailEvent.Encoded;
};

const failedOutboxEvent = (payload: typeof MailEvent.Encoded) =>
  payload._tag === "outbox.updated" && payload.status === "failed"
    ? Option.some(payload)
    : Option.none();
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
    events: readonly StoredEvent[]
  ): Effect.Effect<readonly StoredMailEvent[]> =>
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
    eventHeads: (viewer) =>
      Effect.promise(() =>
        db
          .select({ id: mailAccount.id, head: mailAccount.eventSeq })
          .from(mailAccount)
          .where(ownedBy(viewer))
      ).pipe(
        Effect.map((rows) =>
          Object.fromEntries(rows.map(({ id, head }) => [id, head]))
        ),
        Effect.withSpan("MailStore.eventHeads")
      ),
    eventsAfter: (viewer, accountId, after, limit) =>
      Effect.gen(function* () {
        const [owner] = yield* Effect.promise(() =>
          db
            .select({ id: mailAccount.id })
            .from(mailAccount)
            .where(and(eq(mailAccount.id, accountId), ownedBy(viewer)))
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
  } satisfies Pick<
    MailStoreShape,
    "eventHeads" | "eventsAfter" | "pruneEvents"
  >;
});
