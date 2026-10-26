import type { SealedTablesAsync } from "@avazal/crypto/sealed-tables-async";
import type { Database } from "@avazal/db/client";
import { mailOutbox } from "@avazal/db/schema";
import { MailOutbox } from "@avazal/mail/sealed-tables";
import { LiveSend } from "@avazal/schema/mail-ai";
import type { HeldReason, OutboxSource } from "@avazal/schema/outbox";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Schema } from "effect";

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

export const heldSend = async (
  db: Db,
  sealed: SealedTablesAsync,
  source: OutboxSource,
  sourceId: string
): Promise<HeldReason | null> => {
  const [latest] = await db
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
    .limit(1);
  if (latest?.status !== "failed") {
    return null;
  }
  const [opened] = await sealed.open(MailOutbox, [latest]);
  return opened?.lastError?._tag === "Held" ? opened.lastError.reason : null;
};
