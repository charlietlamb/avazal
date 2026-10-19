import { MailAccountId } from "@avazal/mail/account";
import { MailMessageId } from "@avazal/mail/events";
import { Schema } from "effect";

const ClassifyJob = Schema.TaggedStruct("Classify", {
  accountId: MailAccountId,
  messageId: MailMessageId,
  labelsOnly: Schema.optional(Schema.Boolean),
});
export type ClassifyJob = typeof ClassifyJob.Type;

export const AiJob = Schema.Union(ClassifyJob);
export type AiJob = typeof AiJob.Type;

export const encodeAiJob = Schema.encodeSync(Schema.parseJson(AiJob));
export const decodeAiJob = Schema.decodeUnknown(Schema.parseJson(AiJob));
