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
const TYPERS = FIXTURE_MEMBERS.filter(
  (member) => member.externalId !== FIXTURE_BOARD.me
)
  .slice(0, 4)
  .map((member) => member.externalId);

const CYCLE = [1, 2, 4, 0] as const;

const TYPERS_BY_SCENE: Partial<
  Record<ChatMessageScene, (tick: number) => number>
> = {
  typing: () => 1,
  "typing-many": () => 4,
  "typing-cycle": (tick) => CYCLE[tick % CYCLE.length] ?? 0,
};

export function useFixtureTyping(
  scene: ChatMessageScene | null,
  data: ChatData
) {
  const conversationId = data.messages.data?.conversation.id;
  const threadRootId = data.thread.data?.root.id ?? null;
  useEffect(() => {
    const typersAt = scene === null ? undefined : TYPERS_BY_SCENE[scene];
    if (typersAt === undefined || conversationId === undefined) {
      return;
    }
    let tick = 0;
    const place = (memberId: (typeof TYPERS)[number]) => ({
      conversationId,
      threadRootId,
      memberId,
    });
    const signal = () => {
      const count = typersAt(tick);
      tick += 1;
      for (const [index, memberId] of TYPERS.entries()) {
        if (index < count) {
          realtimeStore.typing({ workspaceId: WORKSPACE, ...place(memberId) });
        } else {
          realtimeStore.spoke(place(memberId));
        }
      }
    };
    signal();
    const timer = setInterval(signal, TYPING_SEND_EVERY_MS);
    return () => {
      clearInterval(timer);
      for (const memberId of TYPERS) {
        realtimeStore.spoke(place(memberId));
      }
    };
  }, [conversationId, scene, threadRootId]);
}
