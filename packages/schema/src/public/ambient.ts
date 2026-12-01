import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { UndoToken } from "../agents/runs/events";
import {
  AgentNoticeTemplate,
  BudgetExceeded,
  ChatMessageRef,
  EffectRejected,
} from "../ambient/effects";
import { LinkKind } from "../ambient/links";
import { TriggerId } from "../ambient/triggers/trigger-id";
import { ConversationId, describedExternalId } from "../chat/ids";
import { describedId } from "../ids/prefixed-id";
import { MemberId } from "../principal";
import { ObjectRef } from "../refs/object-ref";
import { AgentAuthentication } from "./agent-authentication";
import { rpc } from "./rpc";

export const AppliedEffect = Schema.Struct({
  target: ObjectRef.annotations({
    description:
      "What the effect created or changed: the task, the message or the link target.",
  }),
  undo: UndoToken,
}).annotations({ identifier: "AppliedEffect" });
export type AppliedEffect = typeof AppliedEffect.Type;

export const TaskCreateInput = Schema.Struct({
  conversationId: ConversationId,
  listId: describedExternalId(
    "The Slack List to add the task to, in this conversation. A fileId from lists_list."
  ),
  title: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(200)),
  messageId: Schema.optional(
    describedExternalId(
      "The message the task is about. The task is linked to it."
    )
  ),
});
export type TaskCreateInput = typeof TaskCreateInput.Type;

export const ReminderSetInput = Schema.Struct({
  ...ChatMessageRef.fields,
  at: Schema.Date,
  who: Schema.optional(MemberId).annotations({
    description:
      "The person to remind. Defaults to you. They must be in the conversation.",
  }),
});
export type ReminderSetInput = typeof ReminderSetInput.Type;

export const NoticeSendInput = Schema.Struct({
  ...ChatMessageRef.fields,
  who: describedId(
    MemberId,
    "The Slack member to notify, from people_list. They must be in the conversation."
  ),
  template: AgentNoticeTemplate,
  triggerId: Schema.optional(TriggerId),
});
export type NoticeSendInput = typeof NoticeSendInput.Type;

export const LinkAddInput = Schema.Struct({
  from: ObjectRef,
  to: ObjectRef,
  kind: LinkKind,
});
export type LinkAddInput = typeof LinkAddInput.Type;

export class PublicAmbientApi extends HttpApiGroup.make("ambient")
  .add(
    rpc("tasks", "create", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Create a task",
      description:
        "Add a task to a Slack List in the conversation, linked to the message it is about. Undoable.",
    })
      .setPayload(TaskCreateInput)
      .addSuccess(AppliedEffect)
      .addError(EffectRejected)
  )
  .add(
    rpc("reminders", "set", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Set a reminder",
      description:
        "Remind you, or a person in the conversation, about a message at a time. Undoable.",
    })
      .setPayload(ReminderSetInput)
      .addSuccess(AppliedEffect)
      .addError(EffectRejected)
  )
  .add(
    rpc("notices", "send", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Notify a person in Avazal",
      description:
        "Send an in-app notice about a message to a person in the conversation. The text comes from the template; there is no free text. Undoable.",
    })
      .setPayload(NoticeSendInput)
      .addSuccess(AppliedEffect)
      .addError(EffectRejected)
      .addError(BudgetExceeded)
  )
  .add(
    rpc("links", "add", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Link two things",
      description:
        "Record that a message, thread, email, task or issue relates to another. A link someone removed stays removed. Undoable.",
    })
      .setPayload(LinkAddInput)
      .addSuccess(AppliedEffect)
      .addError(EffectRejected)
  )
  .middleware(AgentAuthentication) {}
