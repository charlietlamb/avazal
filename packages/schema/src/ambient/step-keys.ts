import type { AgentRunId } from "../agents/runs/ids";
import type { UserId } from "../principal";
import type { RunNoticeOutcome } from "./effects";
import type { TriggerId } from "./triggers/trigger-id";

export const stepKeys = {
  runNotice: (runId: AgentRunId, outcome: RunNoticeOutcome, seq: number) =>
    `run:${runId}:${outcome}:${seq}`,
  triggerPaused: (triggerId: TriggerId, since: Date) =>
    `trigger:${triggerId}:paused:${since.getTime()}`,
  triggerTurnOn: (triggerId: TriggerId, createdAt: Date) =>
    `trigger:${triggerId}:turn_on:${createdAt.getTime()}`,
  channelDraft: (runId: AgentRunId, conversationId: string) =>
    `run:${runId}:Channel:${conversationId}`,
  threadDraft: (runId: AgentRunId) => `run:${runId}:Thread`,
  listRow: (runId: AgentRunId, listId: string) => `run:${runId}:List:${listId}`,
  ownerDm: (runId: AgentRunId) => `run:${runId}:Me`,
  welcome: (userId: UserId) => `welcome:${userId}`,
  draft: (trackingKey: string, shipmentKey: string) =>
    `draft:${trackingKey}:${shipmentKey}`,
  urgent: (conversationId: string, messageId: string, userId: UserId) =>
    `urgent:${conversationId}:${messageId}:${userId}`,
} as const;
