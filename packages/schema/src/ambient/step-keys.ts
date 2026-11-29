import type { AgentRunId } from "../agents/runs/ids";
import type { UserId } from "../principal";
import type { RunNoticeOutcome } from "./effects";
import type { TriggerId } from "./triggers/trigger-id";

export const stepKeys = {
  runNotice: (runId: AgentRunId, outcome: RunNoticeOutcome, seq: number) =>
    `run-notice:${runId}:${outcome}:${seq}`,
  triggerPaused: (triggerId: TriggerId, since: Date) =>
    `trigger-paused:${triggerId}:${since.getTime()}`,
  channelDraft: (runId: AgentRunId, conversationId: string) =>
    `channel-draft:${runId}:${conversationId}`,
  listRow: (runId: AgentRunId, listId: string) => `list-row:${runId}:${listId}`,
  welcome: (userId: UserId) => `welcome:${userId}`,
  draft: (trackingKey: string, shipmentKey: string) =>
    `draft:${trackingKey}:${shipmentKey}`,
  urgent: (conversationId: string, messageId: string, userId: UserId) =>
    `urgent:${conversationId}:${messageId}:${userId}`,
} as const;
