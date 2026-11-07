import type { ConversationId } from "@avazal/schema/chat/ids";
import { useLayoutEffect } from "react";
import { useEnsureTab } from "@/tabs/navigation/use-ensure-tab";
import {
  type TabActions,
  useTabActions,
} from "@/tabs/navigation/use-tab-actions";
import { CHAT_HOME_TAB, type ChatTab } from "@/tabs/store/tab-schema";
import { openInNewTab, previewTabs } from "@/tabs/store/tab-store";

export function useChatTabs({
  activeId,
  current,
  preview,
}: {
  readonly activeId: ConversationId | null;
  readonly current: ChatTab | null;
  readonly preview: readonly ChatTab[] | null;
}): TabActions {
  useLayoutEffect(() => {
    if (preview !== null) {
      previewTabs(preview);
    }
  }, [preview]);
  useEnsureTab(activeId === null ? CHAT_HOME_TAB : null, openInNewTab);
  useEnsureTab(current);
  return useTabActions({
    activeId: activeId ?? CHAT_HOME_TAB.id,
  });
}
