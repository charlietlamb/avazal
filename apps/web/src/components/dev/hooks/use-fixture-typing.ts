import { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useEffect } from "react";
import type { ChatData } from "@/chat/data/chat-data";
import { TYPING_SEND_EVERY_MS } from "@/chat/realtime/realtime-model";
import { realtimeStore } from "@/chat/realtime/realtime-store";
import {
  FIXTURE_BOARD,
  FIXTURE_MEMBERS,
} from "@/components/dev/chat/fixtures/chat-fixture-store";
import type { ChatMessageScene } from "@/components/dev/chat/scenes/chat-message-scenes";

const WORKSPACE = ChatWorkspaceId.make("chws_preview");
const memberId = FIXTURE_MEMBERS.find(
  (member) => member.externalId !== FIXTURE_BOARD.me
)?.externalId;

export function useFixtureTyping(
  scene: ChatMessageScene | null,
  data: ChatData
) {
  const conversationId = data.messages.data?.conversation.id;
  useEffect(() => {
    if (
      scene !== "typing" ||
      conversationId === undefined ||
      memberId === undefined
    ) {
      return;
    }
    const signal = () =>
      realtimeStore.typing({
        workspaceId: WORKSPACE,
        conversationId,
        threadRootId: null,
        memberId,
      });
    signal();
    const timer = setInterval(signal, TYPING_SEND_EVERY_MS);
    return () => {
      clearInterval(timer);
      realtimeStore.spoke({ conversationId, threadRootId: null, memberId });
    };
  }, [conversationId, scene]);
}
