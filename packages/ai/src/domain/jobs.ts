import { MailAccountId } from "@avazal/mail/account";
import { MailMessageId } from "@avazal/mail/events";
import { Schema } from "effect";

export const AiJob = Schema.Union(
  Schema.TaggedStruct("Classify", {
    accountId: MailAccountId,
    messageId: MailMessageId,
  })
);
export type AiJob = typeof AiJob.Type;

export const encodeAiJob = Schema.encodeSync(Schema.parseJson(AiJob));
export const decodeAiJob = Schema.decodeUnknown(Schema.parseJson(AiJob));
