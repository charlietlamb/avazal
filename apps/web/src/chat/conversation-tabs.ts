import type { ConversationTab } from "@avazal/schema/chat";
import type { ConversationPanel } from "@/chat/chat-view";

export interface TabEntry {
  readonly count: number | null;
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
        count: null,
        panel: { kind, fileId: tab.fileId },
      },
    ];
  });
};

export const conversationTabs = (
  tabs: readonly ConversationTab[],
  pins: { readonly count: number | null } | null
): readonly TabEntry[] => [
  {
    key: "messages",
    label: "Messages",
    count: null,
    panel: { kind: "messages" },
  },
  { key: "files", label: "Files", count: null, panel: { kind: "files" } },
  ...(pins !== null && pins.count !== null && pins.count > 0
    ? [
        {
          key: "pins",
          label: "Pins",
          count: pins.count,
          panel: { kind: "pins" } as const,
        },
      ]
    : []),
  ...fileTabs(tabs, "canvas"),
  ...fileTabs(tabs, "list"),
];

export const panelKey = (panel: ConversationPanel) =>
  panel.kind === "canvas" || panel.kind === "list"
    ? `${panel.kind}:${panel.fileId}`
    : panel.kind;
