import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { AgentRunId } from "../agents/runs/ids";
import { ConversationId, ExternalId } from "../chat/ids";
import { MemberId } from "../principal";
import { ObjectRef } from "../refs/object-ref";
import { LinkId } from "./links";
import { TriggerId } from "./triggers/trigger-id";

export const ReceiptId = Schema.TemplateLiteral("arcp_", Schema.String)
  .pipe(Schema.brand("ReceiptId"))
  .annotations({ identifier: "ReceiptId" });
export type ReceiptId = typeof ReceiptId.Type;

export const NoticeTemplate = Schema.Literal(
  "needs_you",
  "fyi",
  "done"
).annotations({
  identifier: "NoticeTemplate",
  description:
    "needs_you: the message needs the person. fyi: worth a look, nothing to do. done: the work on the message is finished.",
});
export type NoticeTemplate = typeof NoticeTemplate.Type;

export const NOTICE_TITLE: Readonly<Record<NoticeTemplate, string>> = {
  needs_you: "Needs you",
  fyi: "For you to see",
  done: "Done",
};

export const ChatMessageRef = Schema.Struct({
  conversationId: ConversationId,
  messageId: ExternalId,
});
export type ChatMessageRef = typeof ChatMessageRef.Type;

export const AmbientEffect = Schema.Union(
  Schema.TaggedStruct("CreateTask", {
    conversationId: ConversationId,
    listId: ExternalId,
    itemId: ExternalId,
    linkId: Schema.optional(LinkId),
  }),
  Schema.TaggedStruct("Remind", {
    ...ChatMessageRef.fields,
    who: MemberId,
    at: Schema.Date,
    existed: Schema.Boolean,
    previous: Schema.NullOr(Schema.Date),
  }),
  Schema.TaggedStruct("Notify", {
    ...ChatMessageRef.fields,
    who: MemberId,
    template: NoticeTemplate,
    triggerId: Schema.optional(TriggerId),
  }),
  Schema.TaggedStruct("AddLink", { linkId: LinkId })
);
export type AmbientEffect = typeof AmbientEffect.Type;

export const EffectReceipt = Schema.Struct({
  id: ReceiptId,
  effect: AmbientEffect,
  target: ObjectRef,
  runId: Schema.optional(AgentRunId),
  at: Schema.Date,
  undoneAt: Schema.optional(Schema.Date),
});
export type EffectReceipt = typeof EffectReceipt.Type;

export class EffectNotUndoable extends Schema.TaggedError<EffectNotUndoable>()(
  "EffectNotUndoable",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class EffectRejected extends Schema.TaggedError<EffectRejected>()(
  "EffectRejected",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class BudgetExceeded extends Schema.TaggedError<BudgetExceeded>()(
  "BudgetExceeded",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 429 })
) {}
