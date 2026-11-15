import type { Database } from "@avazal/db/client";
import { mailClassification } from "@avazal/db/schema";
import type { Tx } from "@avazal/mail/repositories/sync/events";
import { eq } from "drizzle-orm";

type Db = typeof Database.Service;

export const storedSource = (db: Db | Tx, messageId: string) =>
  db
    .select({ source: mailClassification.source })
    .from(mailClassification)
    .where(eq(mailClassification.messageId, messageId))
    .then(([row]) => row?.source);
