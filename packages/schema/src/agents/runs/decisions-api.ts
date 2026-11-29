import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import { AskInput } from "../../public/runs";
import { QuestionClosed, RunNotFound } from "./errors";
import { ToolInput } from "./events";
import { AgentRunId, AskId } from "./ids";
import { MAX_PROMPT } from "./run";

export const AskStatus = Schema.Literal(
  "pending",
  "approved",
  "edited",
  "dismissed",
  "replied",
  "expired"
);
export type AskStatus = typeof AskStatus.Type;

export const AskAnswer = Schema.Union(
  Schema.Struct({ decision: Schema.Literal("approved", "dismissed") }),
  Schema.Struct({ decision: Schema.Literal("edited"), input: ToolInput }),
  Schema.Struct({
    decision: Schema.Literal("replied"),
    text: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(MAX_PROMPT)),
  })
);
export type AskAnswer = typeof AskAnswer.Type;

export const AskView = Schema.Struct({
  ...AskInput.fields,
  id: AskId,
  runId: AgentRunId,
  expiresAt: Schema.Date,
  createdAt: Schema.Date,
});
export type AskView = typeof AskView.Type;

export class AskNotFound extends Schema.TaggedError<AskNotFound>()(
  "AskNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class AskExpired extends Schema.TaggedError<AskExpired>()(
  "AskExpired",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 410 })
) {}

export class NotApprover extends Schema.TaggedError<NotApprover>()(
  "NotApprover",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class NotUndoable extends Schema.TaggedError<NotUndoable>()(
  "NotUndoable",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

const ASKS_PATH = "/v1/agents/asks";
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
      .setPath(Schema.Struct({ runId: AgentRunId, stepId: Schema.String }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(RunNotFound)
      .addError(NotUndoable)
  )
  .middleware(Authentication) {}
