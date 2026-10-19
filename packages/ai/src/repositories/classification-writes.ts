import type { Database } from "@avazal/db/client";
import { mailClassification, mailMessage } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { appendEvents, lockAccount } from "@avazal/mail/event-log";
import type { Classification, LabelProbability } from "@avazal/schema/mail-ai";
import { eq } from "drizzle-orm";
import { type StoredClassification, supersedes } from "../domain/supersedes";
import { classifiedEvent, replaceAssignments } from "./label-assignments";

type Db = typeof Database.Service;

export interface ClassificationWrite {
  readonly accountId: MailAccountId;
  readonly assignments: readonly LabelProbability[];
  readonly classification: Classification;
  readonly model: string | null;
  readonly now: Date;
  readonly organizationId: string;
  readonly threadId: string;
}

const storedColumns = {
  tab: mailClassification.tab,
  source: mailClassification.source,
  fromPerson: mailClassification.fromPerson,
  needsReply: mailClassification.needsReply,
  labels: mailClassification.labels,
};

export const existingClassification = (db: Db, messageId: string) =>
  db
    .select(storedColumns)
    .from(mailClassification)
    .where(eq(mailClassification.messageId, messageId))
    .then(([row]) => row as StoredClassification | undefined);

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
    const [existing] = await tx
      .select(storedColumns)
      .from(mailClassification)
      .where(eq(mailClassification.messageId, classification.messageId));
    if (
      !supersedes(classification, existing as StoredClassification | undefined)
    ) {
      return false;
    }
    const values = {
      tab: classification.tab,
      source: classification.source,
      fromPerson: classification.fromPerson,
      needsReply: classification.needsReply,
      labels: classification.labels,
      model: write.model,
      classifiedAt: write.now,
    };
    await tx
      .insert(mailClassification)
      .values({
        messageId: classification.messageId,
        organizationId: write.organizationId,
        accountId: write.accountId,
        threadId: write.threadId,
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
