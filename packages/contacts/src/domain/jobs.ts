import { createHash } from "node:crypto";
import { MailAccountId } from "@avazal/mail/account";
import { MailMessageId } from "@avazal/mail/events";
import { Schema } from "effect";

export const ContactJob = Schema.Union(
  Schema.TaggedStruct("ProjectContacts", {
    accountId: MailAccountId,
    messageIds: Schema.Array(MailMessageId),
    priority: Schema.Literal("realtime", "backfill"),
  }),
  Schema.TaggedStruct("BackfillContacts", { accountId: MailAccountId }),
  Schema.TaggedStruct("ProjectMeetings", {
    accountId: MailAccountId,
    syncedAt: Schema.Date,
  }),
  /* Google People sync is gone; jobs queued before it went still decode. */
  Schema.TaggedStruct("SyncPeople", {
    accountId: MailAccountId,
    requestedAt: Schema.Date,
  }),
  Schema.TaggedStruct("ForgetPeople", { accountId: MailAccountId })
);
export type ContactJob = typeof ContactJob.Type;

export const encodeContactJob = Schema.encodeSync(Schema.parseJson(ContactJob));

export const contactGroupOf = (job: ContactJob) => `${job.accountId}:contacts`;

export const contactDeduplicationId = (job: ContactJob) =>
  createHash("sha256").update(encodeContactJob(job)).digest("hex");
