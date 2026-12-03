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

const ClassifyReactionJob = Schema.TaggedStruct("ClassifyReaction", {
  organizationId: Schema.String,
  conversationId: ConversationId,
  messageId: ExternalId,
  memberId: ExternalId,
});
export type ClassifyReactionJob = typeof ClassifyReactionJob.Type;

export type ChatMessageJob = ClassifyChatJob | ClassifyReactionJob;

export const AiJob = Schema.Union(
  ClassifyJob,
  DraftJob,
  ClassifyChatJob,
  ClassifyReactionJob
);
export type AiJob = typeof AiJob.Type;

const isChatJob = (job: AiJob): job is ChatMessageJob =>
  job._tag === "ClassifyChat" || job._tag === "ClassifyReaction";

export const laneOf = (job: AiJob): AiLane =>
  isChatJob(job) ? "realtime" : (job.lane ?? "realtime");

export const groupOf = (job: AiJob) =>
  isChatJob(job) ? job.conversationId : job.accountId;

export const encodeAiJob = Schema.encodeSync(Schema.parseJson(AiJob));
export const decodeAiJob = Schema.decodeUnknown(Schema.parseJson(AiJob));
