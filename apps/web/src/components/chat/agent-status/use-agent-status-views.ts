import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { agentStatusTtl } from "@avazal/schema/chat-realtime-api";
import { agentStatusLines } from "@/chat/agent-status-model";
import { memberSpeaker, type Speaker } from "@/chat/chat-directory";
import { useAgentStatuses } from "@/chat/use-realtime";
import { useChatDirectory } from "@/components/chat/chat-context";

const FADE_MS = 200;

export interface AgentStatusView {
  readonly fadesAfterMs: number;
  readonly key: string;
  readonly lines: readonly string[];
  readonly speaker: Speaker;
}

export function useAgentStatusViews(
  conversationId: ConversationId,
  threadRootId: ExternalId,
  latestReplyAt: Date | null
): readonly AgentStatusView[] {
  const { members } = useChatDirectory();
  return useAgentStatuses(conversationId, threadRootId, latestReplyAt).map(
    (entry) => {
      const member = memberSpeaker(members, entry.memberId);
      const speaker = { ...member, name: entry.displayName ?? member.name };
      return {
        fadesAfterMs: agentStatusTtl(entry.session) - FADE_MS,
        key: `${entry.memberId}:${entry.eventAt}`,
        lines: agentStatusLines(entry, speaker.name),
        speaker,
      };
    }
  );
}
