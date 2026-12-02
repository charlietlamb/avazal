import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { RunNotFound } from "../../agents/runs/errors";
import { AgentRunId } from "../../agents/runs/ids";
import { AgentPick, RunView } from "../../agents/runs/run";
import {
  PAST_MATCH_LEVELS_PATH,
  PAST_MATCHES_PATH,
  TRIGGER_DESCRIBE_PATH,
  TRIGGER_PREVIEW_PATH,
  TRIGGER_RETRY_PATH,
  TRIGGER_RUN_NOW_PATH,
  TRIGGER_RUNS_PATH,
  TRIGGER_SKIPS_PATH,
  TRIGGERS_PATH,
} from "../../ambient/triggers/api";
import {
  ComposeDescribeInput,
  ComposeDescribeReply,
} from "../../ambient/triggers/describe";
import {
  AgentUnavailable,
  SharedKeyRequired,
  SharedListRoute,
  TriggerLimit,
  TriggerNotFound,
} from "../../ambient/triggers/errors";
import {
  TriggerPreviewInput,
  TriggerPreviewReply,
} from "../../ambient/triggers/github-draft";
import {
  PastMatch,
  PastMatchesQuery,
  PastMatchLevels,
  TriggerMiss,
} from "../../ambient/triggers/past-match";
import { TriggerSkip } from "../../ambient/triggers/skip";
import {
  Trigger,
  TriggerDraft,
  TriggerSwitch,
} from "../../ambient/triggers/trigger";
import { TriggerId } from "../../ambient/triggers/trigger-id";
import { RateLimited } from "../../errors";
import { TriggerRunStarted } from "../../public/triggers";
import { FeatureAccess } from "../workspace-features";

const TriggerPath = Schema.Struct({ triggerId: TriggerId });
const RunPath = Schema.Struct({ runId: AgentRunId });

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
      .addError(SharedListRoute)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.post("describe", TRIGGER_DESCRIBE_PATH)
      .setPayload(ComposeDescribeInput)
      .addSuccess(ComposeDescribeReply)
      .addError(RateLimited)
  )
  .add(
    HttpApiEndpoint.post("preview", TRIGGER_PREVIEW_PATH)
      .setPayload(TriggerPreviewInput)
      .addSuccess(TriggerPreviewReply)
  )
  .add(
    HttpApiEndpoint.put("update", `${TRIGGERS_PATH}/:triggerId`)
      .setPath(TriggerPath)
      .setPayload(TriggerDraft)
      .addSuccess(Trigger)
      .addError(TriggerNotFound)
      .addError(SharedKeyRequired)
      .addError(AgentUnavailable)
      .addError(SharedListRoute)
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
    HttpApiEndpoint.post("matchLevels", PAST_MATCH_LEVELS_PATH)
      .setPayload(PastMatchesQuery)
      .addSuccess(PastMatchLevels)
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
  .add(
    HttpApiEndpoint.get("skips", TRIGGER_SKIPS_PATH).addSuccess(
      Schema.Array(TriggerSkip)
    )
  )
  .add(
    HttpApiEndpoint.post("runNow", TRIGGER_RUN_NOW_PATH)
      .setPath(TriggerPath)
      .addSuccess(TriggerRunStarted)
      .addError(TriggerNotFound)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.post("retry", TRIGGER_RETRY_PATH)
      .setPath(RunPath)
      .addSuccess(TriggerRunStarted)
      .addError(RunNotFound)
      .addError(TriggerNotFound)
      .addError(AgentUnavailable)
      .addError(HttpApiError.Forbidden)
  )
  .middleware(FeatureAccess("triggers")) {}
