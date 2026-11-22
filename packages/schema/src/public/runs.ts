import { HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import {
  AskAction,
  AskDecision,
  OperationName,
  ReportFields,
  ToolInput,
  WebUrl,
} from "../agents/runs/events";
import { AgentRunId, AskId } from "../agents/runs/ids";
import { ConversationId } from "../chat/ids";
import { OrganizationId } from "../principal";
import { AgentAuthentication } from "./agent-authentication";
import { rpc } from "./rpc";

export const RunPlace = Schema.Struct({
  conversationId: Schema.optional(ConversationId),
  threadId: Schema.optional(Schema.String),
});
export type RunPlace = typeof RunPlace.Type;

export const RunGrant = Schema.Struct({
  runId: AgentRunId,
  organizationId: OrganizationId,
  place: RunPlace,
  tools: Schema.Array(OperationName),
});
export type RunGrant = typeof RunGrant.Type;

export class OutsideRun extends Schema.TaggedError<OutsideRun>()(
  "OutsideRun",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class ToolNotGranted extends Schema.TaggedError<ToolNotGranted>()(
  "ToolNotGranted",
  { tool: Schema.String, message: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class AskFirst extends Schema.TaggedError<AskFirst>()(
  "AskFirst",
  { action: AskAction, message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export const AskInput = Schema.Struct({
  question: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(200)),
  detail: Schema.optional(Schema.String.pipe(Schema.maxLength(2000))),
  link: Schema.optional(WebUrl),
  options: Schema.optional(
    Schema.Array(Schema.NonEmptyTrimmedString).pipe(Schema.maxItems(4))
  ),
  action: Schema.optional(AskAction).annotations({
    description:
      "The outward tool call you want approved. Once approved, call that tool with this input, or with the edited input from the answer.",
  }),
});
export type AskInput = typeof AskInput.Type;

export const AskResult = Schema.Union(
  Schema.Struct({
    status: Schema.Literal("answered"),
    decision: AskDecision,
    text: Schema.optional(Schema.String),
    input: Schema.optional(ToolInput),
  }),
  Schema.Struct({ status: Schema.Literal("pending"), askId: AskId })
);
export type AskResult = typeof AskResult.Type;

export class PublicRunsApi extends HttpApiGroup.make("runs")
  .add(
    rpc("runs", "report", {
      scope: null,
      risk: "inApp",
      summary: "Report what you did",
      description:
        "Call this last in a run handed to you by Avazal: a one-line summary, done, needs_you or failed, and links to what you made. A second call replaces the first.",
    })
      .setPayload(ReportFields)
      .addSuccess(Schema.Struct({}))
      .addError(OutsideRun)
  )
  .add(
    rpc("runs", "ask", {
      scope: null,
      risk: "inApp",
      summary: "Ask the person who handed you this run",
      description:
        "Ask a question, or set action to get approval for a tool that reaches people outside Avazal. If the answer is pending, report needs_you and stop; the answer comes back to you later.",
    })
      .setPayload(AskInput)
      .addSuccess(AskResult)
      .addError(OutsideRun)
  )
  .middleware(AgentAuthentication) {}
