import type { Database } from "@avazal/db/client";
import { mailClassification, mailMessage } from "@avazal/db/schema";
import {
  appendEvents,
  lockAccount,
} from "@avazal/mail/repositories/sync/events";
import type { Classification } from "@avazal/schema/mail/ai";
import {
  type MailAccountId,
  toMailMessageId,
} from "@avazal/schema/mail/events";
import { eq } from "drizzle-orm";
import { isDecided } from "../../domain/classification-source";
import { storedSource } from "./stored-source";

type Db = typeof Database.Service;

export interface ClassificationWrite {
  readonly accountId: MailAccountId;
  readonly classification: Classification;
  readonly model: string | null;
  readonly now: Date;
  readonly organizationId: string;
}

export const writeClassification = (db: Db, write: ClassificationWrite) =>
  db.transaction(async (tx) => {
    const { classification } = write;
    await lockAccount(tx, write.accountId);
    const [message] = await tx
      .select({ id: mailMessage.id, threadId: mailMessage.threadId })
      .from(mailMessage)
      .where(eq(mailMessage.id, classification.messageId));
    if (!message) {
      return false;
    }
    const [existing] = await storedSource(tx, classification.messageId);
    if (isDecided(existing?.source)) {
      return false;
    }
    const values = {
      tab: classification.tab,
      source: classification.source,
      fromPerson: classification.fromPerson,
      needsReply: classification.needsReply,
      model: write.model,
    };
    await tx
      .insert(mailClassification)
      .values({
        messageId: classification.messageId,
        organizationId: write.organizationId,
        ...values,
      })
      .onConflictDoUpdate({
        target: mailClassification.messageId,
        set: values,
      });
    await appendEvents(
      tx,
      { accountId: write.accountId, organizationId: write.organizationId },
      [
        {
          _tag: "message.classified" as const,
          accountId: write.accountId,
          messageId: toMailMessageId(classification.messageId),
          threadId: message.threadId,
        },
      ],
      write.now
    );
    return true;
  });
