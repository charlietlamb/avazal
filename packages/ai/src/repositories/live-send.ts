import type { Database } from "@avazal/db/client";
import { mailOutbox } from "@avazal/db/schema";
import { LiveSend } from "@avazal/schema/mail-ai";
import type { OutboxSource } from "@avazal/schema/outbox";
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
