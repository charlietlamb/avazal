import { useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { patchChatSearch } from "@/chat/chat-view";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";
import { sectionTarget } from "@/mail/section-tabs";
import {
  type ChatTab,
  isChatHomeTab,
  isChatTab,
  isDocumentTab,
  isMailHomeTab,
  isSectionTab,
  type MenuTab,
  type OpenTab,
} from "@/tabs/tab-model";

const INBOX: MailTarget = { tab: "all" };

export const tabTarget = (tab: OpenTab | null): MailTarget => {
  if (tab === null || isMailHomeTab(tab)) {
    return INBOX;
  }
  if (!isSectionTab(tab)) {
    return { thread: tab.id };
  }
  return tab.id === "calendar" ? INBOX : sectionTarget(tab.id);
};

export const chatTabSearch = (tab: ChatTab) => ({
  conversation: tab.id,
  workspace: tab.workspaceId,
});

export function useOpenTab() {
  const navigate = useNavigate();
  const chatHere = useLocation({
    select: ({ pathname }) => pathname === "/chat" || pathname === "/dev/chat",
  });
  const mailHere = useLocation({
    select: ({ pathname }) => pathname === "/" || pathname === "/dev/mail",
  });
  return useCallback(
    (tab: MenuTab | null) => {
      if (tab !== null && isDocumentTab(tab)) {
        navigate({ to: "/files", search: { document: tab.id } });
        return;
      }
      if (tab !== null && isChatHomeTab(tab)) {
        navigate({
          to: chatHere ? "." : "/chat",
          search: patchChatSearch({ kind: "activity", tab: "all" }),
        });
        return;
      }
      if (tab !== null && isChatTab(tab)) {
        navigate({
          to: chatHere ? "." : "/chat",
          search: (previous) => ({
            ...patchChatSearch({
              kind: "conversation",
              conversationId: tab.id,
              threadId: null,
            })(chatHere ? previous : {}),
            workspace: tab.workspaceId,
          }),
        });
        return;
      }
      if (tab !== null && isSectionTab(tab) && tab.id === "calendar") {
        navigate({ to: "/calendar" });
        return;
      }
      const target = tabTarget(tab);
      if (mailHere) {
        navigate({ to: ".", search: patchSearch(target) });
        return;
      }
      navigate({ to: "/", search: patchSearch(target)({}) });
    },
    [navigate, mailHere, chatHere]
  );
}
