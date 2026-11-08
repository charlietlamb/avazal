import type { Database } from "@avazal/db/client";
import { mailClassification, mailMessage } from "@avazal/db/schema";
import {
  appendEvents,
  lockAccount,
} from "@avazal/mail/repositories/sync/events";
import type { Classification, LabelProbability } from "@avazal/schema/mail/ai";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { eq } from "drizzle-orm";
import { supersedes } from "../../domain/drafts/supersedes";
import { classifiedEvent, replaceAssignments } from "./label-assignments";
import { storedClassification } from "./stored-classification";

type Db = typeof Database.Service;

export interface ClassificationWrite {
  readonly accountId: MailAccountId;
  readonly assignments: readonly LabelProbability[];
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
      .select({ id: mailMessage.id })
      .from(mailMessage)
      .where(eq(mailMessage.id, classification.messageId));
    if (!message) {
      return false;
    }
    const existing = await storedClassification(tx, classification.messageId);
    if (!supersedes(classification, existing)) {
      return false;
    }
    const values = {
      tab: classification.tab,
      source: classification.source,
      fromPerson: classification.fromPerson,
      needsReply: classification.needsReply,
      labels: classification.labels,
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
    await replaceAssignments(tx, {
      messageId: classification.messageId,
      organizationId: write.organizationId,
      assignments: write.assignments,
      now: write.now,
    });
    await appendEvents(
      tx,
      { accountId: write.accountId, organizationId: write.organizationId },
      [classifiedEvent(write.accountId, classification.messageId)],
      write.now
    );
    return true;
  });
