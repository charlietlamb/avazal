import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useEffect } from "react";
import type { ChatData } from "@/chat/data/chat-data";
import { realtimeStore } from "@/chat/realtime/realtime-store";
import { FIXTURE_MEMBERS } from "@/components/dev/chat/fixtures/chat-fixture-store";
import type { ChatMessageScene } from "@/components/dev/chat/scenes/chat-message-scenes";

const AGENT_COUNT = new Map<ChatMessageScene | null, number>([
  ["agent", 1],
  ["agents", 3],
]);
const WORKSPACE = ChatWorkspaceId.make("chws_preview");
const AGENT_LINES = [
  ["Reading the thread", "Checking the contract", "Writing a reply"],
  [],
  [],
] as const;

export function useFixtureAgents(
  scene: ChatMessageScene | null,
  data: ChatData
) {
  const messages = data.messages.data?.messages ?? [];
  const root = messages.find(
    (message) => (message.thread?.replyCount ?? 0) > 0
  );
  const count = AGENT_COUNT.get(scene) ?? 0;
  const rootId = root?.id ?? null;
  const conversationId = root?.conversationId ?? null;
  useEffect(() => {
    if (rootId === null || conversationId === null || count === 0) {
      return;
    }
    const agents = FIXTURE_MEMBERS.slice(0, count);
    agents.forEach((agent, index) => {
      realtimeStore.agentStatus({
        workspaceId: WORKSPACE,
        conversationId,
        threadRootId: rootId,
        memberId: agent.externalId,
        status: "is searching files",
        loadingMessages: AGENT_LINES[index] ?? [],
        displayName: null,
        session: false,
        eventAt: Date.now(),
      });
    });
    return realtimeStore.agentsLost;
  }, [conversationId, count, rootId]);
}
