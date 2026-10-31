import { useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { type ChatView, patchChatSearch } from "@/chat/chat-view";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";
import { sectionTarget } from "@/mail/section-tabs";
import { settingsEntry } from "@/settings/settings-sections";
import {
  type ChatTab,
  isBlankTab,
  isChatHomeTab,
  isChatTab,
  isDocumentTab,
  isFilesHomeTab,
  isMailHomeTab,
  isSectionTab,
  isSettingsTab,
  type MenuTab,
  type OpenTab,
} from "@/tabs/tab-model";
import { showBlankTab } from "@/tabs/tab-store";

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

const isFilesTab = (tab: MenuTab) => isDocumentTab(tab) || isFilesHomeTab(tab);

const filesSearch = (tab: MenuTab) => ({
  document: isDocumentTab(tab) ? tab.id : undefined,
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
      if (tab !== null && isBlankTab(tab)) {
        showBlankTab(tab.id);
        return;
      }
      if (tab !== null && isSettingsTab(tab)) {
        navigate({ to: settingsEntry(tab.section).to });
        return;
      }
      if (tab !== null && isFilesTab(tab)) {
        navigate({ to: "/files", search: filesSearch(tab) });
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
