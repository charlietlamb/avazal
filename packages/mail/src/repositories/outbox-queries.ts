import { mailOutbox } from "@avazal/db/schema";
import { and, asc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { Effect, Option } from "effect";
import type { OutboxRepositoryShape } from "./outbox";
import {
  claimable,
  decodeOutboxId,
  makeOutboxReader,
  ownedBy,
} from "./outbox-rows";

export const makeOutboxQueries = Effect.gen(function* () {
  const { db, first, many, query } = yield* makeOutboxReader;
  return {
    findSent: (owner, providerMessageId) =>
      first("findSent", () =>
        db
          .select()
          .from(mailOutbox)
          .where(
            and(
              ownedBy(owner),
              eq(mailOutbox.providerMessageId, providerMessageId),
              eq(mailOutbox.status, "sent")
            )
          )
          .limit(1)
      ).pipe(Effect.annotateLogs({ organizationId: owner.organizationId })),
    get: (id) =>
      first("get", () =>
        db.select().from(mailOutbox).where(eq(mailOutbox.id, id))
      ).pipe(Effect.annotateLogs({ outboxId: id })),
    firstCreatedAt: (accountId) =>
      query("firstCreatedAt", () =>
        db
          .select({ createdAt: mailOutbox.createdAt })
          .from(mailOutbox)
          .where(eq(mailOutbox.accountId, accountId))
          .orderBy(asc(mailOutbox.createdAt))
          .limit(1)
      ).pipe(
        Effect.map(([row]) =>
          Option.map(Option.fromNullable(row), ({ createdAt }) => createdAt)
        )
      ),
    liveSince: (accountId, since) =>
      many("liveSince", () =>
        db
          .select()
          .from(mailOutbox)
          .where(
            and(
              eq(mailOutbox.accountId, accountId),
              inArray(mailOutbox.status, ["scheduled", "sending", "sent"]),
              gte(mailOutbox.sendAt, since)
            )
          )
          .orderBy(asc(mailOutbox.sendAt))
      ).pipe(Effect.annotateLogs({ accountId })),
    byMessageId: (messageId) =>
      first("byMessageId", () =>
        db.select().from(mailOutbox).where(eq(mailOutbox.messageId, messageId))
      ),
    listScheduled: (owner) =>
      many("listScheduled", () =>
        db
          .select()
          .from(mailOutbox)
          .where(and(ownedBy(owner), eq(mailOutbox.status, "scheduled")))
          .orderBy(asc(mailOutbox.sendAt), asc(mailOutbox.id))
      ).pipe(Effect.annotateLogs({ organizationId: owner.organizationId })),
    unsettled: (updatedBefore, limit) =>
      many("unsettled", () =>
        db
          .select()
          .from(mailOutbox)
          .where(
            and(
              isNull(mailOutbox.settledAt),
              inArray(mailOutbox.status, ["sent", "failed", "cancelled"]),
              lt(mailOutbox.updatedAt, updatedBefore)
            )
          )
          .orderBy(asc(mailOutbox.updatedAt))
          .limit(limit)
      ),
    due: (now, leaseExpiredBefore, limit) =>
      query("due", () =>
        db
          .select({ id: mailOutbox.id })
          .from(mailOutbox)
          .where(claimable(now, leaseExpiredBefore))
          .orderBy(asc(mailOutbox.sendAt))
          .limit(limit)
      ).pipe(Effect.map((rows) => rows.map((row) => decodeOutboxId(row.id)))),
  } satisfies Pick<
    OutboxRepositoryShape,
    | "findSent"
    | "get"
    | "firstCreatedAt"
    | "liveSince"
    | "byMessageId"
    | "listScheduled"
    | "unsettled"
    | "due"
  >;
});
