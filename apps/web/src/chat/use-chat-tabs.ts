import type { ConversationId } from "@avazal/schema/chat-ids";
import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect } from "react";
import { patchChatSearch } from "@/chat/chat-view";
import { CHAT_HOME_TAB, type ChatTab } from "@/tabs/tab-model";
import { openInNewTab, previewTabs, rememberChatTab } from "@/tabs/tab-store";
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
    if (activeId === null) {
      openInNewTab(CHAT_HOME_TAB);
    }
  }, [activeId]);
  const id = current?.id;
  const workspaceId = current?.workspaceId;
  const title = current?.title;
  const glyph = current?.glyph;
  const image = current?.image;
  useLayoutEffect(() => {
    if (
      id !== undefined &&
      workspaceId !== undefined &&
      title !== undefined &&
      glyph !== undefined &&
      image !== undefined
    ) {
      rememberChatTab({ id, kind: "chat", workspaceId, title, glyph, image });
    }
  }, [id, workspaceId, title, glyph, image]);
  return useTabActions({
    activeId: activeId ?? CHAT_HOME_TAB.id,
    onEmpty: () => {
      if (activeId === null) {
        navigate({ to: "/" }).catch(() => undefined);
        return;
      }
      navigate({
        to: ".",
        search: patchChatSearch({ kind: "activity", tab: "all" }),
      }).catch(() => undefined);
    },
  });
}
