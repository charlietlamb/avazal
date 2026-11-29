import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import {
  AgentRejected,
  ConnectionNotFound,
  QuestionClosed,
  RunFinished,
  RunNotFound,
} from "./errors";
import { Envelope } from "./events";
import { AgentRunId } from "./ids";
import { FollowUp, RunAnswer, RunDraft, RunView } from "./run";

export const RunSnapshot = Schema.Struct({
  run: RunView,
  events: Schema.Array(Envelope),
});
export type RunSnapshot = typeof RunSnapshot.Type;

export const RUNS_PATH = "/v1/agents/runs";

export const runEventsPath = (runId: AgentRunId) =>
  `${RUNS_PATH}/${runId}/events`;

const RunPath = Schema.Struct({ runId: AgentRunId });

export class AgentRunsApi extends HttpApiGroup.make("agentRuns")
  .add(HttpApiEndpoint.get("list", RUNS_PATH).addSuccess(Schema.Array(RunView)))
  .add(
    HttpApiEndpoint.get("get", `${RUNS_PATH}/:runId`)
      .setPath(RunPath)
      .addSuccess(RunSnapshot)
      .addError(RunNotFound)
  )
  .add(
    HttpApiEndpoint.post("start", RUNS_PATH)
      .setPayload(RunDraft)
      .addSuccess(RunView, { status: 201 })
      .addError(ConnectionNotFound)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.post("send", `${RUNS_PATH}/:runId/messages`)
      .setPath(RunPath)
      .setPayload(FollowUp)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(RunNotFound)
      .addError(RunFinished)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.post("answer", `${RUNS_PATH}/:runId/answers`)
      .setPath(RunPath)
      .setPayload(RunAnswer)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(RunNotFound)
      .addError(RunFinished)
      .addError(QuestionClosed)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.post("cancel", `${RUNS_PATH}/:runId/cancel`)
      .setPath(RunPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(RunNotFound)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.get("events", `${RUNS_PATH}/:runId/events`)
      .setPath(RunPath)
      .setUrlParams(
        Schema.Struct({ after: Schema.optional(Schema.NumberFromString) })
      )
      .addError(RunNotFound)
  )
  .middleware(Authentication) {}
