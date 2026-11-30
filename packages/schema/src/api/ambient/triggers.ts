import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { AgentPick, RunView } from "../../agents/runs/run";
import {
  PAST_MATCHES_PATH,
  TRIGGER_DESCRIBE_PATH,
  TRIGGER_RUNS_PATH,
  TRIGGERS_PATH,
} from "../../ambient/triggers/api";
import { DescribeInput, DescribeReply } from "../../ambient/triggers/describe";
import {
  AgentUnavailable,
  SharedKeyRequired,
  TriggerLimit,
  TriggerNotFound,
} from "../../ambient/triggers/errors";
import {
  PastMatch,
  PastMatchesQuery,
  TriggerMiss,
} from "../../ambient/triggers/past-match";
import {
  Trigger,
  TriggerDraft,
  TriggerSwitch,
} from "../../ambient/triggers/trigger";
import { TriggerId } from "../../ambient/triggers/trigger-id";
import { RateLimited } from "../../errors";
import { FeatureAccess } from "../workspace-features";

const TriggerPath = Schema.Struct({ triggerId: TriggerId });

export class TriggersApi extends HttpApiGroup.make("triggers")
  .add(
    HttpApiEndpoint.get("list", TRIGGERS_PATH).addSuccess(Schema.Array(Trigger))
  )
  .add(
    HttpApiEndpoint.post("create", TRIGGERS_PATH)
      .setPayload(TriggerDraft)
      .addSuccess(Trigger, { status: 201 })
      .addError(TriggerLimit)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.post("describe", TRIGGER_DESCRIBE_PATH)
      .setPayload(DescribeInput)
      .addSuccess(DescribeReply)
      .addError(RateLimited)
  )
  .add(
    HttpApiEndpoint.put("update", `${TRIGGERS_PATH}/:triggerId`)
      .setPath(TriggerPath)
      .setPayload(TriggerDraft)
      .addSuccess(Trigger)
      .addError(TriggerNotFound)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.put("toggle", `${TRIGGERS_PATH}/:triggerId/enabled`)
      .setPath(TriggerPath)
      .setPayload(TriggerSwitch)
      .addSuccess(Trigger)
      .addError(TriggerNotFound)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.put("reconnect", `${TRIGGERS_PATH}/:triggerId/agent`)
      .setPath(TriggerPath)
      .setPayload(AgentPick)
      .addSuccess(Trigger)
      .addError(TriggerNotFound)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.del("remove", `${TRIGGERS_PATH}/:triggerId`)
      .setPath(TriggerPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(TriggerNotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.post("matches", PAST_MATCHES_PATH)
      .setPayload(PastMatchesQuery)
      .addSuccess(Schema.Array(PastMatch))
      .addError(TriggerNotFound)
  )
  .add(
    HttpApiEndpoint.post("miss", `${TRIGGERS_PATH}/:triggerId/misses`)
      .setPath(TriggerPath)
      .setPayload(TriggerMiss)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(TriggerNotFound)
  )
  .add(
    HttpApiEndpoint.get("runs", TRIGGER_RUNS_PATH).addSuccess(
      Schema.Array(RunView)
    )
  )
  .middleware(FeatureAccess("triggers")) {}
