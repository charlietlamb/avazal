import { agentRun, agentRunEvent } from "@avazal/db/schema";
import { RunAccess } from "@avazal/schema/agents/connections/access";
import {
  nextRunState,
  type RunEvent,
  RunState,
} from "@avazal/schema/agents/runs/events";
import {
  CaptainSnapshot,
  HarnessId,
  Target,
} from "@avazal/schema/agents/runs/harness";
import type {
  AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import type { RunModel } from "@avazal/schema/agents/runs/models";
import {
  RouteDelivery,
  type RunOutcome,
  type RunReport,
  type RunSource,
  type RunView,
  type TriggerCause,
} from "@avazal/schema/agents/runs/run";
import { RunMatch } from "@avazal/schema/ambient/triggers/fired";
import type { GitHubNativeInput } from "@avazal/schema/ambient/triggers/native-github";
import {
  NativeProgress,
  type SlackNativeInput,
  type SlackResult,
} from "@avazal/schema/ambient/triggers/native-slack";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Option, Schema } from "effect";
import { ThreadReply } from "../ports/run-replies";

export type RunRow = Omit<
  typeof agentRun.$inferSelect,
  | "title"
  | "source"
  | "outcome"
  | "routesQueuedAt"
  | "nativeKind"
  | "nativeInput"
  | "nativeResult"
> & {
  readonly title: string;
  readonly source: RunSource;
  readonly outcome: RunOutcome | null;
  readonly nativeInput: SlackNativeInput | GitHubNativeInput | null;
  readonly nativeResult: SlackResult | null;
};

export const viewColumns = {
  id: agentRun.id,
  organizationId: agentRun.organizationId,
  requesterUserId: agentRun.requesterUserId,
  connectionId: agentRun.connectionId,
  access: agentRun.access,
  triggerId: agentRun.triggerId,
  triggerCause: agentRun.triggerCause,
  executor: agentRun.executor,
  nativeProgress: agentRun.nativeProgress,
  harness: agentRun.harness,
  model: agentRun.model,
  modelFallback: agentRun.modelFallback,
  title: agentRun.title,
  target: agentRun.target,
  captain: agentRun.captain,
  state: agentRun.state,
  externalUrl: agentRun.externalUrl,
  source: agentRun.source,
  bound: agentRun.bound,
  reply: agentRun.reply,
  outcome: agentRun.outcome,
  deliveries: agentRun.deliveries,
  match: agentRun.match,
  lastSeq: agentRun.lastSeq,
  createdAt: agentRun.createdAt,
  updatedAt: agentRun.updatedAt,
};

export const eventColumns = {
  id: agentRunEvent.id,
  organizationId: agentRunEvent.organizationId,
  runId: agentRunEvent.runId,
  seq: agentRunEvent.seq,
  at: agentRunEvent.at,
  event: agentRunEvent.event,
};

export type RunViewRow = Pick<RunRow, keyof typeof viewColumns>;

const decodeHarness = Schema.decodeUnknownSync(HarnessId);
const decodeAccess = Schema.decodeUnknownSync(RunAccess);
const decodeState = Schema.decodeUnknownSync(RunState);
const decodeTarget = Schema.decodeUnknownOption(Target);
const decodeCaptain = Schema.decodeUnknownOption(CaptainSnapshot);
const decodeReply = Schema.decodeUnknownOption(ThreadReply);
const decodeNativeProgress = Schema.decodeUnknownOption(NativeProgress);
const decodeMatch = Schema.decodeUnknownOption(RunMatch);
const decodeDeliveries = Schema.decodeUnknownOption(
  Schema.Array(RouteDelivery)
);

const reportOf = ({
  outcome,
  deliveries,
}: Pick<RunViewRow, "outcome" | "deliveries">): {
  readonly report?: RunReport;
} =>
  outcome === null && deliveries === null
    ? {}
    : {
        report: {
          summary: outcome?.summary ?? null,
          failure: outcome?.failure ?? null,
          outputs: outcome?.outputs ?? [],
          deliveries: Option.getOrElse(decodeDeliveries(deliveries), () => []),
        },
      };

const modelOf = ({
  model,
  modelFallback,
}: Pick<RunViewRow, "model" | "modelFallback">): {
  readonly model?: RunModel;
} =>
  model === null
    ? {}
    : {
        model:
          modelFallback === null
            ? { id: model }
            : { id: model, fallbackFrom: modelFallback },
      };

export const harnessOf = (row: Pick<RunRow, "harness">) =>
  decodeHarness(row.harness);

export const accessOf = (row: Pick<RunRow, "access">) =>
  decodeAccess(row.access);

export const stateOf = (row: Pick<RunRow, "state">) => decodeState(row.state);

export const viewOf = (row: RunViewRow): RunView => ({
  id: row.id as AgentRunId,
  harness: harnessOf(row),
  connectionId: row.connectionId as AgentConnectionId | null,
  access: accessOf(row),
  title: row.title,
  target: Option.getOrNull(decodeTarget(row.target)),
  ...Option.match(decodeCaptain(row.captain), {
    onNone: () => ({}),
    onSome: (captain) => ({ captain }),
  }),
  state: stateOf(row),
  externalUrl: row.externalUrl,
  replyId: Option.getOrNull(decodeReply(row.reply))?.messageId ?? null,
  source: row.source,
  bound: row.bound,
  requesterId: row.requesterUserId,
  ...(row.triggerId === null ? {} : { triggerId: row.triggerId as TriggerId }),
  ...(row.triggerCause === null
    ? {}
    : { cause: row.triggerCause as TriggerCause }),
  ...Option.match(decodeMatch(row.match), {
    onNone: () => ({}),
    onSome: (match) => ({ match }),
  }),
  ...(row.executor === "native" ? { executor: row.executor } : {}),
  ...Option.match(decodeNativeProgress(row.nativeProgress), {
    onNone: () => ({}),
    onSome: (nativeProgress) => ({ nativeProgress }),
  }),
  ...reportOf(row),
  ...modelOf(row),
  lastSeq: row.lastSeq,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export const nextState = (
  current: RunState,
  events: readonly RunEvent[]
): RunState =>
  events.reduce<RunState>(
    (state, event) =>
      event._tag === "StateChanged" ? nextRunState(state, event.state) : state,
    current
  );
