import { HttpApiSchema } from "@effect/platform";
import { Effect, ParseResult, Schema } from "effect";
import { AgentRunId } from "../agents/runs/ids";
import {
  ConversationId,
  ExternalId,
  SlackFileId,
  SlackListItemId,
  SlackMessageId,
} from "../chat/ids";
import { PrefixedId } from "../ids/prefixed-id";
import { MemberId } from "../principal";
import { ObjectRef } from "../refs/object-ref";
import { FieldValue, TodoProgressRevision } from "../tasks/tasks";
import { LinkId } from "./links";
import { PauseReason } from "./triggers/trigger";
import { TriggerId } from "./triggers/trigger-id";

export const ReceiptId = PrefixedId(
  "arcp_",
  "ReceiptId",
  "Record of an action an agent took"
);
export type ReceiptId = typeof ReceiptId.Type;

export const AgentNoticeTemplate = Schema.Literal(
  "needs_you",
  "fyi",
  "done"
).annotations({
  identifier: "AgentNoticeTemplate",
  description:
    "needs_you: the message needs the person. fyi: worth a look, nothing to do. done: the work on the message is finished.",
});
export type AgentNoticeTemplate = typeof AgentNoticeTemplate.Type;

export const NoticeTemplate = Schema.Literal(
  ...AgentNoticeTemplate.literals,
  "urgent",
  "draft_ready",
  "agent_report",
  "welcome",
  "trigger_paused",
  "trigger_turn_on"
).annotations({ identifier: "NoticeTemplate" });
export type NoticeTemplate = typeof NoticeTemplate.Type;

export const NOTICE_TITLE: Readonly<Record<NoticeTemplate, string>> = {
  needs_you: "Needs you",
  fyi: "For you to see",
  done: "Done",
  urgent: "Urgent",
  draft_ready: "Draft ready",
  agent_report: "Agent report",
  welcome: "Welcome",
  trigger_paused: "Trigger paused",
  trigger_turn_on: "Turn on trigger",
};

export const BUDGETED_TEMPLATES = [
  "needs_you",
  "fyi",
  "done",
  "urgent",
] as const satisfies readonly NoticeTemplate[];

export const isBudgeted = (template: NoticeTemplate) =>
  BUDGETED_TEMPLATES.some((budgeted) => budgeted === template);

export const RunNoticeOutcome = Schema.Literal("asks", "finished", "failed");
export type RunNoticeOutcome = typeof RunNoticeOutcome.Type;

const DraftState = Schema.Literal("placed", "exists");

export const ChatMessageRef = Schema.Struct({
  conversationId: ConversationId,
  messageId: SlackMessageId,
});
export type ChatMessageRef = typeof ChatMessageRef.Type;

const NotifyFields = {
  who: MemberId,
  template: NoticeTemplate,
  triggerId: Schema.optional(TriggerId),
  outcome: Schema.optional(RunNoticeOutcome),
  pauseReason: Schema.optional(PauseReason),
  dmChannel: Schema.optional(Schema.String),
  dmTs: Schema.optional(Schema.String),
  draftId: Schema.optional(Schema.String),
  draftState: Schema.optional(DraftState),
};

const CurrentNotify = Schema.TaggedStruct("Notify", {
  subject: ObjectRef,
  ...NotifyFields,
});

const LegacyNotify = Schema.TaggedStruct("Notify", {
  ...ChatMessageRef.fields,
  ...NotifyFields,
});

const decodeConversationId = ParseResult.decodeUnknown(ConversationId);
const decodeExternalId = ParseResult.decodeUnknown(ExternalId);

export const Notify = Schema.Union(
  CurrentNotify,
  Schema.transformOrFail(LegacyNotify, Schema.typeSchema(CurrentNotify), {
    strict: true,
    decode: ({ conversationId, messageId, ...rest }) =>
      ParseResult.succeed({
        ...rest,
        subject: {
          _tag: "Avazal" as const,
          id: conversationId,
          message: messageId,
          thread: null,
        },
      }),
    encode: ({ subject, ...rest }, _, ast) =>
      subject._tag === "Avazal" && subject.message !== null
        ? Effect.map(
            Effect.all({
              conversationId: decodeConversationId(subject.id),
              messageId: decodeExternalId(subject.message),
            }),
            (ref) => ({ ...rest, ...ref })
          )
        : ParseResult.fail(
            new ParseResult.Type(ast, subject, "Only a chat message subject")
          ),
  })
);
export type Notify = typeof Notify.Type;

export const AmbientEffect = Schema.Union(
  Schema.TaggedStruct("CreateTask", {
    conversationId: ConversationId,
    listId: SlackFileId,
    itemId: SlackListItemId,
    linkId: Schema.optional(LinkId),
  }),
  Schema.TaggedStruct("Remind", {
    ...ChatMessageRef.fields,
    who: MemberId,
    at: Schema.Date,
    existed: Schema.Boolean,
    previous: Schema.NullOr(Schema.Date),
  }),
  Notify,
  Schema.TaggedStruct("AddLink", { linkId: LinkId }),
  Schema.TaggedStruct("UpdateTask", {
    conversationId: ConversationId,
    listId: SlackFileId,
    itemId: SlackListItemId,
    changes: Schema.NonEmptyArray(
      Schema.Struct({
        fieldId: Schema.String,
        previous: FieldValue,
        value: FieldValue,
        progressRevision: Schema.optional(TodoProgressRevision),
      })
    ),
    summary: Schema.String,
  })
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
