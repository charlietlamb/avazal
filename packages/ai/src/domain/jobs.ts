import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { MailAccountId, MailMessageId } from "@avazal/schema/mail/events";
import { Schema } from "effect";

export const AiLane = Schema.Literal("realtime", "backfill");
export type AiLane = typeof AiLane.Type;

const ClassifyJob = Schema.TaggedStruct("Classify", {
  accountId: MailAccountId,
  messageId: MailMessageId,
  lane: Schema.optional(AiLane),
});
export type ClassifyJob = typeof ClassifyJob.Type;

const DraftJob = Schema.TaggedStruct("Draft", {
  accountId: MailAccountId,
  threadId: Schema.String,
  messageId: MailMessageId,
  requestedAt: Schema.optional(Schema.Number),
  lane: Schema.optional(AiLane),
});
export type DraftJob = typeof DraftJob.Type;

const ClassifyChatJob = Schema.TaggedStruct("ClassifyChat", {
  organizationId: Schema.String,
  conversationId: ConversationId,
  messageId: ExternalId,
  editedAt: Schema.optional(Schema.Number),
});
export type ClassifyChatJob = typeof ClassifyChatJob.Type;

export const AiJob = Schema.Union(ClassifyJob, DraftJob, ClassifyChatJob);
export type AiJob = typeof AiJob.Type;

export const laneOf = (job: AiJob): AiLane =>
  job._tag === "ClassifyChat" ? "realtime" : (job.lane ?? "realtime");

export const groupOf = (job: AiJob) =>
  job._tag === "ClassifyChat" ? job.conversationId : job.accountId;

export const encodeAiJob = Schema.encodeSync(Schema.parseJson(AiJob));
export const decodeAiJob = Schema.decodeUnknown(Schema.parseJson(AiJob));
