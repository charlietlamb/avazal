import {
  isAgentsHomeTab,
  isBlankTab,
  isChatHomeTab,
  isChatTab,
  isDocumentTab,
  isFilesHomeTab,
  isSectionTab,
  isSettingsTab,
  type OpenTab,
} from "@/tabs/store/tab-schema";

export type TabGroup =
  | "Chat"
  | "Mail"
  | "Calendar"
  | "Files"
  | "Agents"
  | "Settings";

export const TAB_GROUPS: readonly TabGroup[] = [
  "Chat",
  "Mail",
  "Calendar",
  "Files",
  "Agents",
  "Settings",
];

export const tabGroup = (tab: OpenTab): TabGroup => {
  if (isSettingsTab(tab)) {
    return "Settings";
  }
  if (isDocumentTab(tab) || isFilesHomeTab(tab)) {
    return "Files";
  }
  if (isAgentsHomeTab(tab)) {
    return "Agents";
  }
  if (isChatTab(tab) || isChatHomeTab(tab) || isBlankTab(tab)) {
    return "Chat";
  }
  return isSectionTab(tab) && tab.id === "calendar" ? "Calendar" : "Mail";
};
