import { Schema } from "effect";
import { ConversationId, ExternalId } from "../../chat/ids";
import { ObjectId } from "../../refs/object-id";
import { RunState } from "./events";
import { Delivery, HarnessId, Target } from "./harness";
import { AgentCredentialId, AgentRunId } from "./ids";

export const RunSource = Schema.Union(
  Schema.TaggedStruct("Direct", {}),
  Schema.TaggedStruct("ChatThread", {
    conversationId: ConversationId,
    threadRootId: ExternalId,
    messageId: Schema.optional(ExternalId),
    agentMemberId: Schema.optional(ExternalId),
    label: Schema.String,
  }),
  Schema.TaggedStruct("Object", { id: ObjectId, label: Schema.String })
);
export type RunSource = typeof RunSource.Type;

export const RunView = Schema.Struct({
  id: AgentRunId,
  harness: HarnessId,
  credentialId: Schema.NullOr(AgentCredentialId),
  title: Schema.String,
  target: Schema.NullOr(Target),
  state: RunState,
  externalUrl: Schema.NullOr(Schema.String),
  replyId: Schema.NullOr(Schema.String),
  source: RunSource,
  bound: Schema.Boolean,
  requesterId: Schema.String,
  lastSeq: Schema.Int,
  createdAt: Schema.Date,
  updatedAt: Schema.Date,
});
export type RunView = typeof RunView.Type;

export const MAX_PROMPT = 20_000;

const Text = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(MAX_PROMPT)
);

export const AgentPick = Schema.Struct({
  credentialId: AgentCredentialId,
  targetId: Schema.NullOr(Schema.String),
});
export type AgentPick = typeof AgentPick.Type;

export const MAX_RUN_IMAGES = 5;
export const MAX_IMAGE_DATA = 700_000;

export const RunImageType = Schema.Literal(
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp"
);
export type RunImageType = typeof RunImageType.Type;

export const RunImage = Schema.Struct({
  name: Schema.String.pipe(Schema.maxLength(200)),
  mimeType: RunImageType,
  data: Schema.String.pipe(
    Schema.minLength(1),
    Schema.maxLength(MAX_IMAGE_DATA),
    Schema.pattern(/^[A-Za-z0-9+/]+={0,2}$/)
  ),
});
export type RunImage = typeof RunImage.Type;

export const RunDraft = Schema.Struct({
  ...AgentPick.fields,
  prompt: Text,
  title: Schema.optional(Schema.Trim.pipe(Schema.maxLength(120))),
  images: Schema.optional(
    Schema.Array(RunImage).pipe(Schema.maxItems(MAX_RUN_IMAGES))
  ),
  source: RunSource,
  bound: Schema.Boolean,
});
export type RunDraft = typeof RunDraft.Type;

export const FollowUp = Schema.Struct({ text: Text, delivery: Delivery });
export type FollowUp = typeof FollowUp.Type;

export const RunAnswer = Schema.Struct({
  questionId: Schema.String,
  answer: Text,
});
export type RunAnswer = typeof RunAnswer.Type;
