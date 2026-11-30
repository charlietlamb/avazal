import { HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { AgentRunId } from "../agents/runs/ids";
import { DescribeInput, DescribeReply } from "../ambient/triggers/describe";
import {
  AgentUnavailable,
  SharedKeyRequired,
  TriggerLimit,
  TriggerNotFound,
} from "../ambient/triggers/errors";
import { Trigger, TriggerDraft } from "../ambient/triggers/trigger";
import { TriggerId } from "../ambient/triggers/trigger-id";
import { RateLimited } from "../errors";
import { FeatureOff } from "../workspace-features";
import { AgentAuthentication } from "./agent-authentication";
import { rpc, rpcList } from "./rpc";

const TriggerRef = Schema.Struct({ triggerId: TriggerId });

export const TriggerUpdateInput = Schema.Struct({
  ...TriggerRef.fields,
  draft: TriggerDraft,
});
export type TriggerUpdateInput = typeof TriggerUpdateInput.Type;

export const TriggerEnabledInput = Schema.Struct({
  ...TriggerRef.fields,
  enabled: Schema.Boolean,
});
export type TriggerEnabledInput = typeof TriggerEnabledInput.Type;

export const TriggerRunStarted = Schema.Struct({ runId: AgentRunId });
export type TriggerRunStarted = typeof TriggerRunStarted.Type;

export class PublicTriggersApi extends HttpApiGroup.make("triggers")
  .add(
    rpcList(
      "triggers",
      "list",
      { errorSchema: HttpApiError.Forbidden },
      {
        scope: "chat:read",
        risk: "read",
        summary: "List triggers",
        description:
          "Your triggers and your workspace's team triggers: when each fires, which agent runs it, and where it reports.",
        item: Trigger,
      }
    )
  )
  .add(
    rpc("triggers", "get", {
      scope: "chat:read",
      risk: "read",
      summary: "Read a trigger",
    })
      .setPayload(TriggerRef)
      .addSuccess(Trigger)
      .addError(TriggerNotFound)
  )
  .add(
    rpc("triggers", "describe", {
      scope: "chat:write",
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
      scope: "chat:write",
      risk: "inApp",
      summary: "Create a trigger",
      description:
        "Save a trigger. A trigger an agent creates is saved off; the owner turns it on.",
    })
      .setPayload(TriggerDraft)
      .addSuccess(Trigger)
      .addError(TriggerLimit)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    rpc("triggers", "pause", {
      scope: "chat:write",
      risk: "inApp",
      summary: "Pause a trigger",
      description:
        "Turn a trigger off. Turning it back on is triggers_set_enabled.",
    })
      .setPayload(TriggerRef)
      .addSuccess(Trigger)
      .addError(TriggerNotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    rpc("triggers", "update", {
      scope: "chat:write",
      risk: "inApp",
      askFirst: true,
      summary: "Change a trigger",
      description: "Replace a trigger's rule, agent, prompt and routes.",
    })
      .setPayload(TriggerUpdateInput)
      .addSuccess(Trigger)
      .addError(TriggerNotFound)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    rpc("triggers", "remove", {
      scope: "chat:write",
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
    rpc("triggers", "run_now", {
      scope: "chat:write",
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
  .add(
    rpc("triggers", "set_enabled", {
      scope: "chat:write",
      risk: "inApp",
      askFirst: true,
      summary: "Turn a trigger on or off",
    })
      .setPayload(TriggerEnabledInput)
      .addSuccess(Trigger)
      .addError(TriggerNotFound)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .addError(FeatureOff)
  .middleware(AgentAuthentication) {}
