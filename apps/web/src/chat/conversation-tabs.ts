import type { ConversationTab } from "@avazal/schema/chat";
import type { ConversationPanel } from "@/chat/chat-view";

export interface TabEntry {
  readonly key: string;
  readonly label: string;
  readonly panel: ConversationPanel;
}

const fileTabs = (
  tabs: readonly ConversationTab[],
  kind: "canvas" | "list"
): readonly TabEntry[] => {
  const seen = new Set<string>();
  return tabs.flatMap((tab) => {
    if (tab.kind !== kind || tab.fileId === null || seen.has(tab.fileId)) {
      return [];
    }
    seen.add(tab.fileId);
    return [
      {
        key: `${kind}:${tab.fileId}`,
        label: tab.label.trim() || (kind === "canvas" ? "Canvas" : "List"),
        panel: { kind, fileId: tab.fileId },
      },
    ];
  });
};

export const conversationTabs = (
  tabs: readonly ConversationTab[]
): readonly TabEntry[] => [
  { key: "messages", label: "Messages", panel: { kind: "messages" } },
  { key: "files", label: "Files", panel: { kind: "files" } },
  ...fileTabs(tabs, "canvas"),
  ...fileTabs(tabs, "list"),
];

export const panelKey = (panel: ConversationPanel) =>
  panel.kind === "canvas" || panel.kind === "list"
    ? `${panel.kind}:${panel.fileId}`
    : panel.kind;
