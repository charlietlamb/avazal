import { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import {
  ConnectionNotFound,
  QuestionClosed,
  RunFinished,
  RunNotFound,
} from "../../agents/runs/errors";
import { AgentRunId } from "../../agents/runs/ids";
import { FollowUp, RunAnswer, RunDraft, RunView } from "../../agents/runs/run";
import { RUNS_PATH, RunSnapshot } from "../../agents/runs/runs-api";
import { Authentication } from "../authentication";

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
