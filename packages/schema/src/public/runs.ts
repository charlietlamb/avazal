import { RequiredRisk } from "@avazal/agent-api/operation-annotations";
import { RunState } from "@avazal/harnesses/schema/run-state";
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "@effect/platform";
import { Schema } from "effect";
import {
  ApprovalStatus,
  AskAnswer,
  AskExpired,
  AskNotFound,
  NotApprover,
} from "../agents/runs/decisions-api";
import { QuestionClosed, RunNotFound } from "../agents/runs/errors";
import { AskDecision, ReportFields, ToolInput } from "../agents/runs/events";
import { AgentRunId, AskId } from "../agents/runs/ids";
import { AgentUnavailable } from "../ambient/triggers/errors";
import { TrackingNotFound } from "../assistant/tracking";
import { DefaultAgent } from "../chat/messages/saved";
import { describedId } from "../ids/prefixed-id";
import { FeatureOff } from "../workspace-features";
import { AgentAuthentication, OutsideRun } from "./agent-authentication";
import { AskTracking } from "./asks";
import { APPROVAL_OPERATIONS, RUN_STATUS_PATH } from "./endpoints";
import { publicId } from "./ids";
import { RequiredScope, rpc } from "./rpc";
import { ApprovalConflict, ApprovalInput, AskInput } from "./run-ask";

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
  ask: publicId({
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

const RUN_SCOPE = "automations:write";

const RunId = describedId(AgentRunId, "The run id returned by runs.create.");

export const RunAccepted = Schema.extend(
  AskTracking.pipe(Schema.omit("runId")),
  Schema.Struct({ runId: RunId })
).annotations({ identifier: "RunAccepted", description: "Run accepted" });

export const RunStatus = Schema.Struct({
  runId: RunId,
  state: RunState,
  terminal: Schema.Boolean.annotations({
    description:
      "True when the run is done, failed, cancelled or undone. Stop polling.",
  }),
  updatedAt: Schema.Date,
});

const runStatus = HttpApiEndpoint.get("status", RUN_STATUS_PATH)
  .annotate(RequiredScope, RUN_SCOPE)
  .annotate(RequiredRisk, "read")
  .annotate(OpenApi.Summary, "Get run status")
  .annotate(
    OpenApi.Description,
    "Poll the run with the same credential used to create it. Only the run's requester in its workspace can see its status. Requires the `automations:write` scope."
  )
  .setUrlParams(Schema.Struct({ runId: RunId }))
  .addSuccess(RunStatus)
  .addError(RunNotFound);

const describeAccepted = (operation: Record<string, unknown>) => {
  const { responses } = operation;
  if (
    typeof responses !== "object" ||
    responses === null ||
    !(202 in responses)
  ) {
    return operation;
  }
  const accepted = responses[202];
  if (typeof accepted !== "object" || accepted === null) {
    return operation;
  }
  return {
    ...operation,
    responses: {
      ...responses,
      202: {
        ...accepted,
        headers: {
          Location: {
            description:
              "Public URL to poll with GET using the same credentials.",
            schema: { type: "string", format: "uri-reference" },
          },
          "Preference-Applied": {
            description:
              "Confirms that the async response preference was honored.",
            schema: { type: "string", const: "respond-async" },
          },
        },
      },
    },
  };
};

const ApprovalId = Schema.Struct({ id: AskId });

const createApproval = rpc("runs", APPROVAL_OPERATIONS.create, {
  scope: null,
  risk: "inApp",
  summary: "Request a structured approval from the run owner",
})
  .setPayload(ApprovalInput)
  .addSuccess(ApprovalStatus.pick("askId", "status"))
  .addError(OutsideRun)
  .addError(AskNotFound)
  .addError(NotApprover)
  .addError(ApprovalConflict)
  .addError(QuestionClosed);

const approvalStatus = rpc("runs", APPROVAL_OPERATIONS.status, {
  scope: null,
  risk: "read",
  summary: "Read the outcome of an approval requested by this run",
})
  .setPayload(ApprovalId)
  .addSuccess(ApprovalStatus)
  .addError(OutsideRun)
  .addError(AskNotFound);

const withdrawApproval = rpc("runs", APPROVAL_OPERATIONS.withdraw, {
  scope: null,
  risk: "inApp",
  summary: "Withdraw this run's pending approval request",
})
  .setPayload(ApprovalId)
  .addSuccess(Schema.Struct({}))
  .addError(OutsideRun)
  .addError(AskNotFound)
  .addError(NotApprover)
  .addError(AskExpired)
  .addError(QuestionClosed);

export class PublicRunsApi extends HttpApiGroup.make("runs")
  .add(
    rpc("runs", "create", {
      scope: RUN_SCOPE,
      risk: "inApp",
      summary: "Start an agent on an ask",
      description:
        "Claim an ask and start a run on it with the agent you pick. The pick becomes your default agent for the robot reaction.\n\nFor REST polling, send `Prefer: respond-async`. A `202 Accepted` response includes a `Location` header. Poll that URL with GET until `terminal` is true. Without the preference, the response stays `200 OK`.",
    })
      .setPayload(RunCreateInput)
      .setHeaders(
        Schema.Struct({
          prefer: Schema.optional(Schema.String).annotations({
            description:
              "Set to respond-async to receive a 202 with a polling URL.",
          }),
        })
      )
      .addSuccess(AskTracking)
      .addSuccess(RunAccepted, { status: 202 })
      .annotate(OpenApi.Transform, describeAccepted)
      .addError(TrackingNotFound)
      .addError(AgentUnavailable)
  )
  .add(runStatus)
  .add(createApproval)
  .add(approvalStatus)
  .add(withdrawApproval)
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
