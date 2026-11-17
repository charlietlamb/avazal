import type { agentRun } from "@avazal/db/schema";
import { RunAccess } from "@avazal/schema/agents/connections/access";
import type { AgentDeviceId } from "@avazal/schema/agents/device-id";
import {
  nextRunState,
  type RunEvent,
  RunState,
} from "@avazal/schema/agents/runs/events";
import { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type {
  AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Option, Schema } from "effect";
import { ThreadReply } from "../ports/run-replies";

export type RunRow = Omit<typeof agentRun.$inferSelect, "title" | "source"> & {
  readonly title: string;
  readonly source: RunSource;
};

const decodeHarness = Schema.decodeUnknownSync(HarnessId);
const decodeAccess = Schema.decodeUnknownSync(RunAccess);
const decodeState = Schema.decodeUnknownSync(RunState);
const decodeTarget = Schema.decodeUnknownOption(Target);
const decodeReply = Schema.decodeUnknownOption(ThreadReply);

export const harnessOf = (row: RunRow) => decodeHarness(row.harness);

export const accessOf = (row: Pick<RunRow, "access">) =>
  decodeAccess(row.access);

export const stateOf = (row: Pick<RunRow, "state">) => decodeState(row.state);

export const viewOf = (row: RunRow): RunView => ({
  id: row.id as AgentRunId,
  harness: harnessOf(row),
  connectionId: row.connectionId as AgentConnectionId | null,
  access: accessOf(row),
  deviceId: row.deviceId as AgentDeviceId | null,
  title: row.title,
  target: Option.getOrNull(decodeTarget(row.target)),
  state: stateOf(row),
  externalUrl: row.externalUrl,
  replyId: Option.getOrNull(decodeReply(row.reply))?.messageId ?? null,
  source: row.source,
  bound: row.bound,
  requesterId: row.requesterUserId,
  ...(row.triggerId === null ? {} : { triggerId: row.triggerId as TriggerId }),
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
