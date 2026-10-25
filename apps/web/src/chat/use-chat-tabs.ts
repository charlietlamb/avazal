import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { useLayoutEffect } from "react";
import { type ChatTab, isChatTab } from "@/mail/thread-tabs";
import {
  forgetTab,
  previewTabs,
  rememberChatTab,
  useThreadTabs,
} from "@/mail/use-thread-tabs";

export function useChatTabs({
  current,
  preview,
  workspaceId,
}: {
  readonly current: ChatTab | null;
  readonly preview: readonly ChatTab[] | null;
  readonly workspaceId: ChatWorkspaceId | null;
}) {
  const shared = useThreadTabs();
  useLayoutEffect(() => {
    if (preview !== null) {
      previewTabs(preview);
    }
  }, [preview]);
  useLayoutEffect(() => {
    if (current !== null) {
      rememberChatTab(current);
    }
  }, [current]);
  const tabs: readonly ConversationId[] = shared
    .filter(isChatTab)
    .filter((tab) => tab.workspaceId === workspaceId)
    .map((tab) => tab.id);
  return {
    tabs,
    close: (id: ConversationId) => {
      forgetTab(id);
    },
  };
}
