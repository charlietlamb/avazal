import { useLocation, useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";
import { sectionTarget } from "@/mail/section-tabs";
import {
  type ChatTab,
  isChatTab,
  isDocumentTab,
  isHomeTab,
  isSectionTab,
  type MenuTab,
  type OpenTab,
} from "@/tabs/tab-model";

const INBOX: MailTarget = { tab: "all" };

export const tabTarget = (tab: OpenTab | null): MailTarget => {
  if (tab === null) {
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
  const mailHere = useLocation({
    select: ({ pathname }) => pathname === "/" || pathname === "/dev/mail",
  });
  return useCallback(
    (tab: MenuTab | null) => {
      if (tab !== null && isDocumentTab(tab)) {
        navigate({ to: "/files", search: { document: tab.id } });
        return;
      }
      if (tab !== null && isHomeTab(tab)) {
        navigate({ to: "/chat" });
        return;
      }
      if (tab !== null && isChatTab(tab)) {
        navigate({ to: "/chat", search: chatTabSearch(tab) });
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
    [navigate, mailHere]
  );
}
