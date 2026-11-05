import { useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { patchChatSearch } from "@/chat/chat-search-patches";
import type { ChatView } from "@/chat/chat-view";
import { patchSearch } from "@/mail/mail-navigation";
import {
  isChatPath,
  isMailTab,
  mailLocation,
  tabLocation,
  tabTarget,
} from "@/tabs/tab-location";
import {
  isBlankTab,
  isChatHomeTab,
  isChatTab,
  type OpenTab,
} from "@/tabs/tab-schema";
import { showBlankTab } from "@/tabs/tab-store";

const chatRoute = (
  view: ChatView,
  chatHere: boolean,
  extra: Record<string, unknown> = {}
) => ({
  to: chatHere ? "." : "/chat",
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
    select: ({ pathname }) => pathname === "/" || pathname === "/dev/mail",
  });
  return useCallback(
    (tab: OpenTab | null) => {
      if (tab !== null && isBlankTab(tab)) {
        showBlankTab(tab.id);
        return;
      }
      if (tab !== null && isChatHomeTab(tab)) {
        navigate(chatRoute({ kind: "activity", tab: "all" }, chatHere));
        return;
      }
      if (tab !== null && isChatTab(tab)) {
        navigate(
          chatRoute(
            { kind: "conversation", conversationId: tab.id, threadId: null },
            chatHere,
            { workspace: tab.workspaceId }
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
