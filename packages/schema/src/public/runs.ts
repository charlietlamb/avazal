import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  AskAnswer,
  AskExpired,
  AskNotFound,
  NotApprover,
} from "../agents/runs/decisions-api";
import { QuestionClosed } from "../agents/runs/errors";
import {
  AskAction,
  AskDecision,
  ReportFields,
  ToolInput,
  WebUrl,
} from "../agents/runs/events";
import { AskId } from "../agents/runs/ids";
import { AgentUnavailable } from "../ambient/triggers/errors";
import { TrackingNotFound } from "../assistant/tracking";
import { DefaultAgent } from "../chat/messages/saved";
import { FeatureOff } from "../workspace-features";
import { AgentAuthentication, OutsideRun } from "./agent-authentication";
import { AskTracking } from "./asks";
import { PublicId } from "./ids";
import { rpc } from "./rpc";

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

export const RunCreateInput = Schema.Struct({
  ask: PublicId.annotations({
    description: "The message to work on, an id from asks_list.",
  }),
  agent: DefaultAgent,
});
export type RunCreateInput = typeof RunCreateInput.Type;

export const RunAnswerInput = Schema.extend(
  Schema.Struct({ id: AskId }),
  AskAnswer
);
export type RunAnswerInput = typeof RunAnswerInput.Type;

export class PublicRunsApi extends HttpApiGroup.make("runs")
  .add(
    rpc("runs", "create", {
      scope: "automations:write",
      risk: "inApp",
      summary: "Start an agent on an ask",
      description:
        "Claim an ask and start a run on it with the agent you pick. The pick becomes your default agent for the robot reaction.",
    })
      .setPayload(RunCreateInput)
      .addSuccess(AskTracking)
      .addError(TrackingNotFound)
      .addError(AgentUnavailable)
  )
  .add(
    rpc("runs", "update", {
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
  .add(
    rpc("runs", "answer", {
      scope: null,
      personOnly: true,
      risk: "inApp",
      summary: "Answer an agent's ask",
      description:
        "Approve, edit, dismiss or reply to an ask from a run you started. Only that person can answer, never an agent, and an expired ask can't be answered.",
    })
      .setPayload(RunAnswerInput)
      .addSuccess(Schema.Struct({}))
      .addError(AskNotFound)
      .addError(AskExpired)
      .addError(NotApprover)
      .addError(QuestionClosed)
  )
  .addError(FeatureOff)
  .middleware(AgentAuthentication) {}
