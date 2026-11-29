import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ArtifactInput, ArtifactSaved } from "../agents/runs/artifacts";
import {
  AskAction,
  AskDecision,
  ReportFields,
  ToolInput,
  WebUrl,
} from "../agents/runs/events";
import { AskId } from "../agents/runs/ids";
import { AgentAuthentication, OutsideRun } from "./agent-authentication";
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
    rpc("runs", "artifact", {
      scope: null,
      risk: "inApp",
      summary: "Save something you made",
      description:
        "Save a page, screenshots, a markdown report or a file to this run. It shows on the run card and opens in Avazal beside the chat, visible to the workspace. Pages render sandboxed with no network, so inline every script, style and image.",
    })
      .setPayload(ArtifactInput)
      .addSuccess(ArtifactSaved)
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
