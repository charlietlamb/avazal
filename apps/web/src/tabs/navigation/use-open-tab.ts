import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import type { ChatView } from "@/chat/view/chat-view";
import { patchSearch } from "@/mail/state/mail-navigation";
import {
  isChatPath,
  isMailTab,
  mailLocation,
  tabLocation,
  tabTarget,
} from "@/tabs/store/tab-location";
import {
  isBlankTab,
  isChatHomeTab,
  isChatTab,
  type OpenTab,
} from "@/tabs/store/tab-schema";
import { showBlankTab } from "@/tabs/store/tab-store";

const chatRoute = (
  view: ChatView,
  chatHere: boolean,
  extra: Record<string, unknown> = {}
) => ({
  to: chatHere ? "." : WORKSPACE_PATHS.chat,
  search: (previous: Record<string, unknown>) => ({
    ...patchChatSearch(view)(chatHere ? previous : {}),
    ...extra,
  }),
});

export function useOpenTab() {
  const navigate = useNavigate();
  const chatHere = useLocation({
    select: ({ pathname }) => isChatPath(pathname),
  });
  const mailHere = useLocation({
    select: ({ pathname }) =>
      pathname === WORKSPACE_PATHS.home || pathname === "/dev/mail",
  });
  return useCallback(
    (tab: OpenTab | null) => {
      if (tab !== null && isBlankTab(tab)) {
        showBlankTab(tab.id);
        return;
      }
      if (tab !== null && isChatHomeTab(tab)) {
        navigate(chatRoute({ kind: "activity", tab: "unread" }, chatHere));
        return;
      }
      if (tab !== null && isChatTab(tab)) {
        navigate(
          chatRoute(
            {
              kind: "conversation",
              conversationId: tab.conversationId,
              threadId: null,
            },
            chatHere,
            { panel: tab.panel, workspace: tab.workspaceId }
          )
        );
        return;
      }
      if (mailHere && isMailTab(tab)) {
        navigate({ to: ".", search: patchSearch(tabTarget(tab)) });
        return;
      }
      const location = tab === null ? mailLocation(null) : tabLocation(tab);
      if (location !== null) {
        navigate(location);
      }
    },
    [navigate, mailHere, chatHere]
  );
}
