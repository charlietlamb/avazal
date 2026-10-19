import type { Database } from "@avazal/db/client";
import { mailClassification, smartLabelAssignment } from "@avazal/db/schema";
import type { MailAccountId } from "@avazal/mail/account";
import { appendEvents, lockAccount, type Tx } from "@avazal/mail/event-log";
import type { MailMessageId } from "@avazal/mail/events";
import type { LabelProbability } from "@avazal/schema/mail-ai";
import { eq } from "drizzle-orm";
import { sameLabels } from "../domain/label-questions";

type Db = typeof Database.Service;

export interface AssignmentWrite {
  readonly assignments: readonly LabelProbability[];
  readonly messageId: string;
  readonly now: Date;
  readonly organizationId: string;
}

export const replaceAssignments = async (tx: Tx, write: AssignmentWrite) => {
  const existing = await tx
    .select({
      labelId: smartLabelAssignment.labelId,
      probability: smartLabelAssignment.probability,
    })
    .from(smartLabelAssignment)
    .where(eq(smartLabelAssignment.messageId, write.messageId));
  if (sameLabels(existing as LabelProbability[], write.assignments)) {
    return false;
  }
  await tx
    .delete(smartLabelAssignment)
    .where(eq(smartLabelAssignment.messageId, write.messageId));
  if (write.assignments.length > 0) {
    await tx.insert(smartLabelAssignment).values(
      write.assignments.map(({ labelId, probability }) => ({
        messageId: write.messageId,
        labelId,
        probability,
        organizationId: write.organizationId,
        assignedAt: write.now,
      }))
    );
  }
  return true;
};

export const classifiedEvent = (
  accountId: MailAccountId,
  messageId: string
) => ({
  _tag: "message.classified" as const,
  accountId,
  messageId: messageId as MailMessageId,
});

export interface LabelsWrite extends AssignmentWrite {
  readonly accountId: MailAccountId;
  readonly labels: readonly LabelProbability[];
}

export const writeLabels = (db: Db, write: LabelsWrite) =>
  db.transaction(async (tx) => {
    await lockAccount(tx, write.accountId);
    const [stored] = await tx
      .select({ labels: mailClassification.labels })
      .from(mailClassification)
      .where(eq(mailClassification.messageId, write.messageId));
    if (!stored) {
      return false;
    }
    const labelsChanged = !sameLabels(
      stored.labels as LabelProbability[],
      write.labels
    );
    const assignmentsChanged = await replaceAssignments(tx, write);
    if (!(labelsChanged || assignmentsChanged)) {
      return false;
    }
    await tx
      .update(mailClassification)
      .set({ labels: write.labels })
      .where(eq(mailClassification.messageId, write.messageId));
    await appendEvents(
      tx,
      { accountId: write.accountId, organizationId: write.organizationId },
      [classifiedEvent(write.accountId, write.messageId)],
      write.now
    );
    return true;
  });
