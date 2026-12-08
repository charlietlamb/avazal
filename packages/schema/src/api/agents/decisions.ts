import { RunStepId } from "@avazal/harnesses/schema/harness-event";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import {
  AskAnswer,
  AskExpired,
  AskNotFound,
  AskView,
  NotApprover,
  NotUndoable,
} from "../../agents/runs/decisions-api";
import { QuestionClosed, RunNotFound } from "../../agents/runs/errors";
import { AgentRunId, AskId } from "../../agents/runs/ids";
import { Authentication } from "../authentication";

export const ASKS_PATH = "/v1/agents/asks";
const RUNS_PATH = "/v1/agents/runs";

export class AgentDecisionsApi extends HttpApiGroup.make("agentDecisions")
  .add(
    HttpApiEndpoint.get("pending", ASKS_PATH).addSuccess(Schema.Array(AskView))
  )
  .add(
    HttpApiEndpoint.post("decide", `${ASKS_PATH}/:askId`)
      .setPath(Schema.Struct({ askId: AskId }))
      .setPayload(AskAnswer)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(AskNotFound)
      .addError(AskExpired)
      .addError(NotApprover)
      .addError(QuestionClosed)
  )
  .add(
    HttpApiEndpoint.post("undoRun", `${RUNS_PATH}/:runId/undo`)
      .setPath(Schema.Struct({ runId: AgentRunId }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(RunNotFound)
      .addError(NotUndoable)
  )
  .add(
    HttpApiEndpoint.post("undoStep", `${RUNS_PATH}/:runId/steps/:stepId/undo`)
      .setPath(Schema.Struct({ runId: AgentRunId, stepId: RunStepId }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(RunNotFound)
      .addError(NotUndoable)
  )
  .middleware(Authentication) {}
