import type { ConversationId } from "@avazal/schema/chat-ids";
import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect } from "react";
import { patchChatSearch } from "@/chat/chat-view";
import type { ChatTab } from "@/tabs/tab-model";
import { previewTabs, rememberChatTab } from "@/tabs/tab-store";
import { type TabActions, useTabActions } from "@/tabs/use-tab-actions";

export function useChatTabs({
  activeId,
  current,
  preview,
}: {
  readonly activeId: ConversationId | null;
  readonly current: ChatTab | null;
  readonly preview: readonly ChatTab[] | null;
}): TabActions {
  const navigate = useNavigate();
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
  return useTabActions({
    activeId,
    onEmpty: () => {
      navigate({
        to: ".",
        search: patchChatSearch({ kind: "activity", tab: "all" }),
      }).catch(() => undefined);
    },
  });
}
