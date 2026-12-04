import { mailOutbox } from "@avazal/db/schema";
import { and, asc, eq, inArray, isNull, lt } from "drizzle-orm";
import { Effect } from "effect";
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
    "findSent" | "get" | "listScheduled" | "unsettled" | "due"
  >;
});
