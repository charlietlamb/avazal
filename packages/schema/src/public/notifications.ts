import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  AgentNoticeTemplate,
  BudgetExceeded,
  EffectRejected,
} from "../ambient/effects";
import { TriggerId } from "../ambient/triggers/trigger-id";
import { MemberId } from "../principal";
import { AgentAuthentication } from "./agent-authentication";
import { AppliedEffect } from "./applied-effect";
import { PublicId } from "./ids";
import { rpc } from "./rpc";

export const NotificationCreate = Schema.Struct({
  message: PublicId.annotations({
    description: "The message to remind or notify about, a chat message id.",
  }),
  at: Schema.optional(Schema.Date).annotations({
    description: "Remind at this time. Use this or template, not both.",
  }),
  template: Schema.optional(AgentNoticeTemplate).annotations({
    description: "Notify now with this fixed text. Use this or at, not both.",
  }),
  who: Schema.optional(MemberId).annotations({
    description:
      "The person in the conversation. Defaults to you for a reminder; required with template.",
  }),
  triggerId: Schema.optional(TriggerId),
})
  .pipe(
    Schema.filter(
      ({ at, template }) =>
        (at === undefined) !== (template === undefined) ||
        "Pass either at (a reminder) or template (a notice)."
    ),
    Schema.filter(
      ({ template, who }) =>
        template === undefined ||
        who !== undefined ||
        "A notice needs who, the person to tell."
    )
  )
  .annotations({ identifier: "NotificationCreate" });
export type NotificationCreate = typeof NotificationCreate.Type;

export class PublicNotificationsApi extends HttpApiGroup.make("notifications")
  .add(
    rpc("notifications", "create", {
      scope: "automations:write",
      risk: "inApp",
      summary: "Remind or notify someone about a message",
      description:
        "With at, remind you or a person in the conversation about the message at that time. With template, send them an in-app notice now; the text comes from the template, there is no free text. Undoable.",
    })
      .setPayload(NotificationCreate)
      .addSuccess(AppliedEffect)
      .addError(EffectRejected)
      .addError(BudgetExceeded)
  )
  .middleware(AgentAuthentication) {}
