import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatMessageRef } from "../ambient/effects";
import { AgentUnavailable } from "../ambient/triggers/errors";
import { AssistantApi } from "../assistant/api";
import { OwedNotFound } from "../assistant/errors";
import { ReactionSignals } from "../assistant/home";
import {
  OwedGroup,
  OwedItem,
  OwedMarkFields,
  untilIffSnoozed,
} from "../assistant/owed";
import {
  TrackingLinkTarget,
  TrackingNotFound,
  TrackingView,
} from "../assistant/tracking";
import { DefaultAgent } from "../chat/messages/saved";
import { describedId } from "../ids/prefixed-id";
import { FeatureOff } from "../workspace-features";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpc, rpcList } from "./rpc";

export const OwedMarkInput = Schema.Struct({
  ...ChatMessageRef.fields,
  ...OwedMarkFields,
}).pipe(Schema.filter(untilIffSnoozed));
export type OwedMarkInput = typeof OwedMarkInput.Type;

export const TrackingClaimInput = Schema.Struct({
  ...ChatMessageRef.fields,
  signal: Schema.optionalWith(Schema.Boolean, { default: () => true }),
});
export type TrackingClaimInput = typeof TrackingClaimInput.Type;

export const TrackingStartInput = Schema.Struct({
  ...ChatMessageRef.fields,
  agent: DefaultAgent,
});
export type TrackingStartInput = typeof TrackingStartInput.Type;

export const TrackingLinkInput = Schema.Struct({
  ...ChatMessageRef.fields,
  link: TrackingLinkTarget,
});
export type TrackingLinkInput = typeof TrackingLinkInput.Type;

export const TrackingSendInput = Schema.Struct({
  draftId: describedId(
    Schema.NonEmptyTrimmedString,
    "The reply Avazal drafted for a shipped ask, the draft.draftId from owed_list or tracking_start."
  ),
  body: Schema.optional(
    Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(4000))
  ),
});
export type TrackingSendInput = typeof TrackingSendInput.Type;

const strict = { parseOptions: { onExcessProperty: "error" } } as const;

const SlackDmOnly = Schema.Struct({ slackDm: Schema.Boolean }).annotations(
  strict
);

export const SettingsUpdateInput = Schema.Struct({
  reactionSignals: Schema.optionalWith(ReactionSignals, { exact: true }),
  defaultAgent: Schema.optionalWith(Schema.NullOr(DefaultAgent), {
    exact: true,
  }),
  notices: Schema.optionalWith(
    Schema.Struct({
      urgent: Schema.optionalWith(SlackDmOnly, { exact: true }),
      agent: Schema.optionalWith(SlackDmOnly, { exact: true }),
    }).annotations(strict),
    { exact: true }
  ),
}).annotations(strict);
export type SettingsUpdateInput = typeof SettingsUpdateInput.Type;

export class PublicAssistantApi extends HttpApiGroup.make("assistant")
  .add(
    rpcList("owed", "list", endpointOf(AssistantApi, "owed"), {
      scope: "chat:read",
      risk: "read",
      summary: "List what you owe",
      description:
        "Asks in chat addressed to you, or from customers, that nobody has answered yet. Most recent first.",
      item: OwedItem,
      filters: { group: Schema.optional(OwedGroup) },
    })
  )
  .add(
    rpc("owed", "mark", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Mark an owed ask",
      description:
        "Mark an ask done, not yours, not an ask, or snoozed until a time. until is required when snoozing and not allowed otherwise.",
    })
      .setPayload(OwedMarkInput)
      .addSuccess(Schema.Struct({}))
      .addError(OwedNotFound)
  )
  .add(
    rpc("tracking", "claim", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Claim an ask",
      description:
        "Take an owed ask so teammates see it is handled. Set signal to false to claim without the claimed reaction.",
    })
      .setPayload(TrackingClaimInput)
      .addSuccess(TrackingView)
      .addError(TrackingNotFound)
  )
  .add(
    rpc("tracking", "start", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Start an agent on an ask",
      description:
        "Claim an ask and start a run on it with the agent you pick. The pick becomes your default agent for the robot reaction.",
    })
      .setPayload(TrackingStartInput)
      .addSuccess(TrackingView)
      .addError(TrackingNotFound)
      .addError(AgentUnavailable)
  )
  .add(
    rpc("tracking", "link", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Link an ask to an issue or pull request",
      description:
        "Attach a Linear issue or a GitHub pull request to a tracked ask, so it shows as shipped when the pull request merges or the issue closes.",
    })
      .setPayload(TrackingLinkInput)
      .addSuccess(TrackingView)
      .addError(TrackingNotFound)
  )
  .add(
    rpc("tracking", "send", {
      scope: "chat:write",
      risk: "outward",
      askFirst: true,
      summary: "Send a drafted reply",
      description:
        "Post the reply Avazal drafted for a shipped ask, as you, in the original thread. Pass body to send an edited version. Sends once however many times it is called.",
    })
      .setPayload(TrackingSendInput)
      .addSuccess(TrackingView)
      .addError(TrackingNotFound)
  )
  .add(
    rpc("settings", "update", {
      scope: "chat:write",
      risk: "inApp",
      askFirst: true,
      summary: "Change assistant settings",
      description:
        "Change reaction signals, the default agent, or whether urgent asks and agent reports reach you as a Slack DM. No other notification setting changes here.",
    })
      .setPayload(SettingsUpdateInput)
      .addSuccess(Schema.Struct({}))
  )
  .addError(FeatureOff)
  .middleware(AgentAuthentication) {}
