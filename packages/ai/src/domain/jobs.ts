import { MailAccountId } from "@avazal/mail/account";
import { MailMessageId } from "@avazal/mail/events";
import { Schema } from "effect";

export const AiLane = Schema.Literal("realtime", "backfill");
export type AiLane = typeof AiLane.Type;

const ClassifyJob = Schema.TaggedStruct("Classify", {
  accountId: MailAccountId,
  messageId: MailMessageId,
  labelsOnly: Schema.optional(Schema.Boolean),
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

export const AiJob = Schema.Union(ClassifyJob, DraftJob);
export type AiJob = typeof AiJob.Type;

export const laneOf = (job: AiJob): AiLane => job.lane ?? "realtime";

export const encodeAiJob = Schema.encodeSync(Schema.parseJson(AiJob));
export const decodeAiJob = Schema.decodeUnknown(Schema.parseJson(AiJob));
