import {
  CaptainSnapshot,
  Delivery,
  HarnessId,
  Target,
} from "@avazal/harnesses/schema/harness";
import { RunQuestionId } from "@avazal/harnesses/schema/harness-event";
import { RunImage } from "@avazal/harnesses/schema/image";
import { RunModel } from "@avazal/harnesses/schema/models";
import { RunState } from "@avazal/harnesses/schema/run-state";
import { Schema } from "effect";
import { RunMatch } from "../../ambient/triggers/fired";
import { TriggerId } from "../../ambient/triggers/trigger-id";
import {
  ConversationId,
  SlackMemberId,
  SlackMessageId,
  SlackThreadRootId,
} from "../../chat/ids";
import { MessageAuthor } from "../../chat/messages/message";
import { ObjectId } from "../../refs/object-id";
import { RunAccess } from "../connections/access";
import { Outcome } from "./events";
import { AgentConnectionId, AgentRunId } from "./ids";

export const RunSource = Schema.Union(
  Schema.TaggedStruct("Direct", {}),
  Schema.TaggedStruct("ChatThread", {
    conversationId: ConversationId,
    threadRootId: SlackThreadRootId,
    messageId: Schema.optional(SlackMessageId),
    agentMemberId: Schema.optional(SlackMemberId),
    author: Schema.optional(MessageAuthor),
    label: Schema.String,
    excerpt: Schema.optional(Schema.String),
  }),
  Schema.TaggedStruct("Object", { id: ObjectId, label: Schema.String })
);
export type RunSource = typeof RunSource.Type;

export const isSlackAgentThread = (source: RunSource) =>
  source._tag === "ChatThread" && source.agentMemberId !== undefined;

export const RunFailure = Schema.Struct({
  reason: Schema.String,
  detail: Schema.NullOr(Schema.String),
  uncertain: Schema.optional(Schema.Boolean),
});
export type RunFailure = typeof RunFailure.Type;

export const RunOutcome = Schema.Struct({
  summary: Schema.NullOr(Schema.String),
  failure: Schema.NullOr(RunFailure),
  outputs: Schema.Array(Outcome),
});
export type RunOutcome = typeof RunOutcome.Type;

export const ItemChange = Schema.Struct({
  receiptId: Schema.String.pipe(Schema.brand("ReceiptId")),
  summary: Schema.String,
  undone: Schema.optional(Schema.Boolean),
});
export type ItemChange = typeof ItemChange.Type;

export const RouteDelivery = Schema.Struct({
  route: Schema.Literal("Thread", "Channel", "List", "Me"),
  ok: Schema.Boolean,
  reason: Schema.NullOr(Schema.String),
  at: Schema.Date,
  changes: Schema.optional(Schema.Array(ItemChange)),
});
export type RouteDelivery = typeof RouteDelivery.Type;

export const RunReport = Schema.Struct({
  ...RunOutcome.fields,
  deliveries: Schema.Array(RouteDelivery),
});
export type RunReport = typeof RunReport.Type;

export const TriggerCause = Schema.Literal(
  "message",
  "schedule",
  "manual",
  "retry"
);
export type TriggerCause = typeof TriggerCause.Type;

export const RunView = Schema.Struct({
  id: AgentRunId,
  harness: HarnessId,
  connectionId: Schema.NullOr(AgentConnectionId),
  access: RunAccess,
  title: Schema.String,
  target: Schema.NullOr(Target),
  captain: Schema.optional(CaptainSnapshot),
  state: RunState,
  externalUrl: Schema.NullOr(Schema.String),
  replyId: Schema.NullOr(Schema.String),
  source: RunSource,
  bound: Schema.Boolean,
  requesterId: Schema.String,
  triggerId: Schema.optional(TriggerId),
  cause: Schema.optional(TriggerCause),
  match: Schema.optional(RunMatch),
  report: Schema.optional(RunReport),
  model: Schema.optional(RunModel),
  lastSeq: Schema.Int,
  createdAt: Schema.Date,
  updatedAt: Schema.Date,
});
export type RunView = typeof RunView.Type;

export const changesOf = ({ report }: Pick<RunView, "report">) =>
  (report?.deliveries ?? []).flatMap(({ changes = [] }) => changes);

export const markUndone = (
  run: RunView,
  undone: (receiptId: string) => boolean
): RunView =>
  run.report === undefined ||
  !changesOf(run).some(({ receiptId }) => undone(receiptId))
    ? run
    : {
        ...run,
        report: {
          ...run.report,
          deliveries: run.report.deliveries.map(({ changes, ...delivery }) =>
            changes === undefined
              ? delivery
              : {
                  ...delivery,
                  changes: changes.map((change) =>
                    undone(change.receiptId)
                      ? { ...change, undone: true }
                      : change
                  ),
                }
          ),
        },
      };

export const MAX_PROMPT = 20_000;

const Text = Schema.Trim.pipe(
  Schema.minLength(1),
  Schema.maxLength(MAX_PROMPT)
);

export const AgentPick = Schema.Struct({
  connectionId: AgentConnectionId,
  targetId: Schema.NullOr(Schema.String).annotations({
    description:
      "Where the agent runs, such as a device or repository, or null for its default.",
  }),
});
export type AgentPick = typeof AgentPick.Type;

export const ModelPick = Schema.Struct({
  ...AgentPick.fields,
  model: Schema.optional(
    Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(80)).annotations({
      description:
        "The agent's model, from its model list. Missing means the agent's default.",
    })
  ),
});
export type ModelPick = typeof ModelPick.Type;

export const MAX_RUN_IMAGES = 5;

export const RunDraft = Schema.Struct({
  ...ModelPick.fields,
  captainId: Schema.optional(Schema.String),
  prompt: Text,
  title: Schema.optional(Schema.Trim.pipe(Schema.maxLength(120))),
  images: Schema.optional(
    Schema.Array(RunImage).pipe(Schema.maxItems(MAX_RUN_IMAGES))
  ),
  source: RunSource,
  bound: Schema.Boolean,
});
export type RunDraft = typeof RunDraft.Type;

export const FollowUp = Schema.Struct({ text: Text, delivery: Delivery });
export type FollowUp = typeof FollowUp.Type;

export const RunAnswer = Schema.Struct({
  questionId: RunQuestionId,
  answer: Text,
});
export type RunAnswer = typeof RunAnswer.Type;
