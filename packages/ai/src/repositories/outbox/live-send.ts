import type { SealedTablesShape } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { mailOutbox } from "@avazal/db/schema";
import { MailOutbox } from "@avazal/mail/repositories/sealing/sealed-tables";
import { LiveSend } from "@avazal/schema/mail/ai";
import type {
  HeldReason,
  OutboxSource,
} from "@avazal/schema/mail/sending/outbox";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Effect, Schema } from "effect";

type Db = typeof Database.Service;

const decodeLiveSend = Schema.decodeUnknownSync(
  Schema.Struct({ ...LiveSend.fields, sendAt: Schema.DateFromSelf })
);

export const liveSend = (db: Db, source: OutboxSource, sourceId: string) =>
  db
    .select({
      outboxId: mailOutbox.id,
      status: mailOutbox.status,
      sendAt: mailOutbox.sendAt,
    })
    .from(mailOutbox)
    .where(
      and(
        eq(mailOutbox.source, source),
        eq(mailOutbox.sourceId, sourceId),
        inArray(mailOutbox.status, ["scheduled", "sending"])
      )
    )
    .orderBy(desc(mailOutbox.createdAt))
    .limit(1)
    .then(([row]) => (row === undefined ? undefined : decodeLiveSend(row)));

export const heldSend = (
  db: Db,
  sealed: SealedTablesShape,
  source: OutboxSource,
  sourceId: string
): Effect.Effect<HeldReason | null> =>
  Effect.gen(function* () {
    const [latest] = yield* Effect.promise(() =>
      db
        .select({
          id: mailOutbox.id,
          accountId: mailOutbox.accountId,
          status: mailOutbox.status,
          lastError: mailOutbox.lastError,
        })
        .from(mailOutbox)
        .where(
          and(eq(mailOutbox.source, source), eq(mailOutbox.sourceId, sourceId))
        )
        .orderBy(desc(mailOutbox.createdAt))
        .limit(1)
    );
    if (latest?.status !== "failed") {
      return null;
    }
    const [opened] = yield* sealed.open(MailOutbox, [latest]);
    return opened?.lastError?._tag === "Held" ? opened.lastError.reason : null;
  });
