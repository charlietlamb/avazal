import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { OwedNotFound } from "../assistant/errors";
import {
  OwedGroup,
  OwedItem,
  OwedMarkFields,
  OwedMarkKind,
} from "../assistant/owed";
import {
  TrackingLinkTarget,
  TrackingNotFound,
  TrackingView,
} from "../assistant/tracking";
import { FeatureOff } from "../workspace-features";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

const { ref: _ref, ...TrackingFields } = TrackingView.fields;
const { ref: _owedRef, permalink: _permalink, ...OwedFields } = OwedItem.fields;

export const PublicAsk = Schema.Struct({
  ...ItemFields,
  ...OwedFields,
}).annotations({
  identifier: "PublicAsk",
  description:
    "A message addressed to you that nobody has answered, with who asked and where it stands.",
});
export type PublicAsk = typeof PublicAsk.Type;

export const AskTracking = Schema.extend(
  Schema.Struct(ItemFields),
  Schema.partial(Schema.Struct(TrackingFields))
).annotations({
  identifier: "AskTracking",
  description:
    "Where an ask stands: its stage, owner and linked work. Only the id and url when the ask was just marked.",
});
export type AskTracking = typeof AskTracking.Type;

const AskRef = Schema.Struct({
  id: PublicId.annotations({
    description: "The ask, an id from asks_list.",
  }),
});

export const AskUpdateInput = Schema.Struct({
  ...AskRef.fields,
  mark: Schema.optional(OwedMarkKind).annotations({
    description: "done, not_mine, not_ask or snoozed.",
  }),
  until: OwedMarkFields.until,
  claimed: Schema.optional(Schema.Literal(true)).annotations({
    description: "Take the ask so teammates see it is handled.",
  }),
  signal: Schema.optionalWith(Schema.Boolean, {
    default: () => true,
  }).annotations({
    description:
      "With claimed: false claims without the claimed reaction. Default true.",
  }),
  link: Schema.optional(TrackingLinkTarget),
}).pipe(
  Schema.filter(
    ({ mark, until }) =>
      (mark === "snoozed") === (until !== undefined) ||
      "until is required when snoozing and not allowed otherwise"
  ),
  Schema.filter(
    ({ mark, claimed, link }) =>
      mark !== undefined ||
      claimed !== undefined ||
      link !== undefined ||
      "Pass mark, claimed or link."
  )
);
export type AskUpdateInput = typeof AskUpdateInput.Type;

export const AskReplyInput = Schema.Struct({
  ...AskRef.fields,
  draft: Schema.NonEmptyTrimmedString.annotations({
    description: "The drafted reply to send, from the ask's draft.draftId.",
  }),
  body: Schema.optional(
    Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(4000))
  ).annotations({ description: "An edited version to send instead." }),
});
export type AskReplyInput = typeof AskReplyInput.Type;

export class PublicAsksApi extends HttpApiGroup.make("asks")
  .add(
    rpcList("asks", "list", {
      scope: "automations:read",
      risk: "read",
      summary: "List what you owe",
      description:
        "Asks in chat addressed to you, or from customers, that nobody has answered yet. Most recent first.",
      item: PublicAsk,
      filters: { group: Schema.optional(OwedGroup) },
    })
  )
  .add(
    rpc("asks", "update", {
      scope: "automations:write",
      risk: "inApp",
      summary: "Mark, claim or link an ask",
      description:
        "mark: done, not_mine, not_ask, or snoozed until a time (until is required when snoozing and not allowed otherwise). claimed: take the ask so teammates see it is handled. link: attach a Linear issue or a GitHub pull request, so it shows as shipped when the pull request merges or the issue closes.",
    })
      .setPayload(AskUpdateInput)
      .addSuccess(AskTracking)
      .addError(OwedNotFound)
      .addError(TrackingNotFound)
  )
  .add(
    rpc("asks", "reply", {
      scope: "automations:write",
      risk: "outward",
      askFirst: true,
      summary: "Send a drafted reply",
      description:
        "Post the reply Avazal drafted for a shipped ask, as you, in the original thread. Pass body to send an edited version. Sends once however many times it is called.",
    })
      .setPayload(AskReplyInput)
      .addSuccess(AskTracking)
      .addError(TrackingNotFound)
  )
  .addError(FeatureOff)
  .middleware(AgentAuthentication) {}
