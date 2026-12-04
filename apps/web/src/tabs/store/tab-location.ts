import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { linkOptions } from "@tanstack/react-router";
import { sectionTarget } from "@/mail/inbox/section-tabs";
import { type MailTarget, patchSearch } from "@/mail/state/mail-navigation";
import { settingsEntry } from "@/settings/settings-sections";
import { tabGroup } from "@/tabs/bar/tab-group";
import {
  type ChatTab,
  type DocumentTab,
  isAgentsHomeTab,
  isChatTab,
  isDocumentTab,
  isFilesHomeTab,
  isMailHomeTab,
  isSectionTab,
  isSettingsTab,
  type OpenTab,
  type SettingsTab,
} from "@/tabs/store/tab-schema";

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

const chatTabSearch = (tab: ChatTab) => ({
  conversation: tab.conversationId,
  panel: tab.panel,
  workspace: tab.workspaceId,
});

export const isChatPath = (pathname: string) =>
  pathname === WORKSPACE_PATHS.chat || pathname === "/dev/chat";

export const isMailTab = (tab: OpenTab | null) =>
  tab === null || tabGroup(tab) === "Mail";

export const settingsLocation = (tab: SettingsTab) =>
  linkOptions({ to: settingsEntry(tab.section).to });

export const documentLocation = (tab: DocumentTab) =>
  linkOptions({ to: "/w/files", search: { document: tab.id } });

export const AGENTS_HOME_LOCATION = linkOptions({
  to: "/w/agents",
  search: { run: undefined },
});

export const FILES_HOME_LOCATION = linkOptions({
  to: "/w/files",
  search: { document: undefined },
});

export const chatLocation = (tab: ChatTab) =>
  linkOptions({ to: "/w/chat", search: chatTabSearch(tab) });

export const CALENDAR_LOCATION = linkOptions({ to: "/w/calendar" });

export const mailLocation = (tab: OpenTab | null) =>
  linkOptions({ to: "/w", search: patchSearch(tabTarget(tab))({}) });

export const tabLocation = (tab: OpenTab) => {
  if (isSettingsTab(tab)) {
    return settingsLocation(tab);
  }
  if (isDocumentTab(tab)) {
    return documentLocation(tab);
  }
  if (isFilesHomeTab(tab)) {
    return FILES_HOME_LOCATION;
  }
  if (isAgentsHomeTab(tab)) {
    return AGENTS_HOME_LOCATION;
  }
  if (isChatTab(tab)) {
    return chatLocation(tab);
  }
  if (isSectionTab(tab) && tab.id === "calendar") {
    return CALENDAR_LOCATION;
  }
  return isMailTab(tab) ? mailLocation(tab) : null;
};
