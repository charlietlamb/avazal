import type { Database } from "@avazal/db/client";
import { mailClassification } from "@avazal/db/schema";
import type { Tx } from "@avazal/mail/repositories/sync/events";
import { eq } from "drizzle-orm";
import { Schema } from "effect";
import { StoredClassification } from "../../domain/drafts/supersedes";

type Db = typeof Database.Service;

const storedColumns = {
  tab: mailClassification.tab,
  source: mailClassification.source,
  fromPerson: mailClassification.fromPerson,
  needsReply: mailClassification.needsReply,
  labels: mailClassification.labels,
};

const decodeStored = Schema.decodeUnknownSync(StoredClassification);

export const storedClassification = (db: Db | Tx, messageId: string) =>
  db
    .select(storedColumns)
    .from(mailClassification)
    .where(eq(mailClassification.messageId, messageId))
    .then(([row]) => (row === undefined ? undefined : decodeStored(row)));
