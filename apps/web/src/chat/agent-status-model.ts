import { agentStatusTtl } from "@avazal/schema/chat/api/realtime";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatAgentStatusFrame } from "@avazal/schema/chat/live-events";

const CAPITALISED = /^\p{Lu}/u;

export interface AgentStatusEntry extends ChatAgentStatusFrame {
  readonly expiresAt: number;
}

type AgentPlace = Pick<
  ChatAgentStatusFrame,
  "conversationId" | "threadRootId" | "memberId"
>;

const samePlace = (a: AgentPlace, b: AgentPlace) =>
  a.conversationId === b.conversationId &&
  a.threadRootId === b.threadRootId &&
  a.memberId === b.memberId;

export const withAgentStatus = (
  entries: readonly AgentStatusEntry[],
  frame: ChatAgentStatusFrame,
  now: number
): readonly AgentStatusEntry[] => {
  const current = entries.find((entry) => samePlace(entry, frame));
  if (current !== undefined && current.eventAt > frame.eventAt) {
    return entries;
  }
  const others = entries.filter(
    (entry) => entry.expiresAt > now && !samePlace(entry, frame)
  );
  return frame.status === ""
    ? others
    : [...others, { ...frame, expiresAt: now + agentStatusTtl(frame.session) }];
};

export const agentsIn = (
  entries: readonly AgentStatusEntry[],
  conversationId: ConversationId,
  threadRootId: ExternalId,
  latestReplyAt: number,
  now: number
): readonly AgentStatusEntry[] =>
  entries.filter(
    (entry) =>
      entry.conversationId === conversationId &&
      entry.threadRootId === threadRootId &&
      entry.expiresAt > now &&
      (entry.session || entry.eventAt > latestReplyAt)
  );

export const nextAgentExpiry = (
  entries: readonly AgentStatusEntry[],
  now: number
): number | null => {
  const live = entries.map((entry) => entry.expiresAt).filter((at) => at > now);
  return live.length === 0 ? null : Math.min(...live);
};

export const agentStatusLines = (
  entry: AgentStatusEntry,
  name: string
): readonly string[] => {
  if (entry.loadingMessages.length > 0) {
    return entry.loadingMessages;
  }
  if (entry.session) {
    return [`${name} is working`];
  }
  return [
    CAPITALISED.test(entry.status) ? entry.status : `${name} ${entry.status}`,
  ];
};
