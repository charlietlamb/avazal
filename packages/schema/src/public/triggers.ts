import { HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { AgentRunId } from "../agents/runs/ids";
import { DescribeInput, DescribeReply } from "../ambient/triggers/describe";
import {
  AgentUnavailable,
  SharedKeyRequired,
  SharedListRoute,
  TriggerLimit,
  TriggerNotFound,
  UnknownTimeZone,
} from "../ambient/triggers/errors";
import { Trigger, TriggerDraft } from "../ambient/triggers/trigger";
import { TriggerId } from "../ambient/triggers/trigger-id";
import { RateLimited } from "../errors";
import { FeatureOff } from "../workspace-features";
import { AgentAuthentication } from "./agent-authentication";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

export const PublicTrigger = Schema.Struct({
  ...Trigger.fields,
  ...ItemFields,
}).annotations({
  identifier: "PublicTrigger",
  description: "A saved trigger with its owner, state and last run.",
});
export type PublicTrigger = typeof PublicTrigger.Type;

const TriggerRef = Schema.Struct({
  id: TriggerId.annotations({ description: "From triggers_list." }),
});

export const TriggerUpdateInput = Schema.Struct({
  ...TriggerRef.fields,
  draft: Schema.optional(TriggerDraft).annotations({
    description: "The whole rule, agent, prompt and routes.",
  }),
  enabled: Schema.optional(Schema.Boolean).annotations({
    description: "Turn the trigger on or off.",
  }),
}).pipe(
  Schema.filter(
    ({ draft, enabled }) =>
      draft !== undefined ||
      enabled !== undefined ||
      "Pass a draft, enabled, or both."
  )
);
export type TriggerUpdateInput = typeof TriggerUpdateInput.Type;

export const TriggerRunStarted = Schema.Struct({ runId: AgentRunId });
export type TriggerRunStarted = typeof TriggerRunStarted.Type;

export class PublicTriggersApi extends HttpApiGroup.make("triggers")
  .add(
    rpcList("triggers", "list", {
      scope: "automations:read",
      risk: "read",
      summary: "List triggers",
      description:
        "Your triggers and your workspace's team triggers: when each fires, which agent runs it, and where it reports.",
      item: PublicTrigger,
    }).addError(HttpApiError.Forbidden)
  )
  .add(
    rpc("triggers", "get", {
      scope: "automations:read",
      risk: "read",
      resource: "triggers",
      summary: "Read a trigger",
    })
      .setPayload(TriggerRef)
      .addSuccess(PublicTrigger)
      .addError(TriggerNotFound)
  )
  .add(
    rpc("triggers", "describe", {
      scope: "automations:write",
      risk: "inApp",
      summary: "Turn plain words into a trigger",
      description:
        "Describe a rule in words and get back a draft to review, or a question when the words leave something open. Pass the current draft to edit it. Nothing is saved; call triggers_create with the draft.",
    })
      .setPayload(DescribeInput)
      .addSuccess(DescribeReply)
      .addError(RateLimited)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    rpc("triggers", "create", {
      scope: "automations:write",
      risk: "inApp",
      summary: "Create a trigger",
      description:
        "Save a trigger. A trigger an agent creates is saved off; the owner turns it on.",
    })
      .setPayload(TriggerDraft)
      .addSuccess(PublicTrigger)
      .addError(TriggerLimit)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(SharedListRoute)
      .addError(UnknownTimeZone)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    rpc("triggers", "update", {
      scope: "automations:write",
      risk: "inApp",
      askFirst: true,
      summary: "Change a trigger",
      description:
        "Replace a trigger's rule, agent, prompt and routes with draft, and turn it on or off with enabled.",
    })
      .setPayload(TriggerUpdateInput)
      .addSuccess(PublicTrigger)
      .addError(TriggerNotFound)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(SharedListRoute)
      .addError(UnknownTimeZone)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    rpc("triggers", "delete", {
      scope: "automations:write",
      risk: "inApp",
      askFirst: true,
      summary: "Delete a trigger",
    })
      .setPayload(TriggerRef)
      .addSuccess(Schema.Struct({}))
      .addError(TriggerNotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    rpc("triggers", "run", {
      scope: "automations:write",
      risk: "inApp",
      askFirst: true,
      summary: "Try a trigger now",
      description:
        "Start one run of the trigger with its routes dropped, so only its owner is told. Refused inside a trigger's own run.",
    })
      .setPayload(TriggerRef)
      .addSuccess(TriggerRunStarted)
      .addError(TriggerNotFound)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .addError(FeatureOff)
  .middleware(AgentAuthentication) {}
