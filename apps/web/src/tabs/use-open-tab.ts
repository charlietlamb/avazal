import { useNavigate } from "@tanstack/react-router";
import { use, useCallback } from "react";
import { MailHomeContext } from "@/components/mail/mail-link";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";
import { sectionTarget } from "@/mail/section-tabs";
import {
  type ChatTab,
  isChatTab,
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
  const home = use(MailHomeContext);
  return useCallback(
    (tab: MenuTab | null) => {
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
      if (home === ".") {
        navigate({ to: ".", search: patchSearch(target) });
        return;
      }
      navigate({ to: "/", search: patchSearch(target)({}) });
    },
    [navigate, home]
  );
}
