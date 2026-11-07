import type { ConversationTab } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { MAX_TAB_TITLES, type TabTitles } from "@avazal/schema/chat/surfaces";
import type { ConversationPanel } from "@/chat/view/chat-view";

export interface TabEntry {
  readonly key: string;
  readonly label: string;
  readonly panel: ConversationPanel;
}

interface Keyed {
  readonly key: string;
}

export interface TabRow<Entry extends Keyed = TabEntry> {
  readonly inline: readonly Entry[];
  readonly overflow: readonly Entry[];
}

const INLINE_TAB_LIMIT = 10;

const FALLBACK_LABELS = { canvas: "Canvas", list: "List" } as const;

const MESSAGES: TabEntry = {
  key: "messages",
  label: "Messages",
  panel: { kind: "messages" },
};

const FILES: TabEntry = {
  key: "files",
  label: "Files",
  panel: { kind: "files" },
};

const isFileTab = (
  tab: ConversationTab
): tab is ConversationTab & {
  readonly fileId: ExternalId;
  readonly kind: "canvas" | "list";
} => (tab.kind === "canvas" || tab.kind === "list") && tab.fileId !== null;

const fileLabel = (
  tab: ConversationTab & { readonly kind: "canvas" | "list" },
  titles: TabTitles,
  fileId: ExternalId
) => tab.label.trim() || titles[fileId]?.trim() || FALLBACK_LABELS[tab.kind];

export const untitledFileIds = (
  tabs: readonly ConversationTab[]
): readonly ExternalId[] =>
  [
    ...new Set(
      tabs.flatMap((tab) =>
        isFileTab(tab) && tab.label.trim() === "" ? [tab.fileId] : []
      )
    ),
  ].slice(0, MAX_TAB_TITLES);

export const fileTabIds = (
  tabs: readonly ConversationTab[],
  kind: "canvas" | "list"
): readonly ExternalId[] => [
  ...new Set(
    tabs.flatMap((tab) =>
      isFileTab(tab) && tab.kind === kind ? [tab.fileId] : []
    )
  ),
];

export const conversationTabs = (
  tabs: readonly ConversationTab[],
  titles: TabTitles = {}
): readonly TabEntry[] => {
  const entryOf = (tab: ConversationTab): TabEntry | null => {
    if (isFileTab(tab)) {
      return {
        key: `${tab.kind}:${tab.fileId}`,
        label: fileLabel(tab, titles, tab.fileId),
        panel: { kind: tab.kind, fileId: tab.fileId },
      };
    }
    return tab.kind === "files" ? FILES : null;
  };
  const seen = new Set<string>();
  const ordered = tabs.flatMap((tab): readonly TabEntry[] => {
    const entry = entryOf(tab);
    if (entry === null || seen.has(entry.key)) {
      return [];
    }
    seen.add(entry.key);
    return [entry];
  });
  return seen.has(FILES.key)
    ? [MESSAGES, ...ordered]
    : [MESSAGES, FILES, ...ordered];
};

export const tabRow = <Entry extends Keyed>(
  entries: readonly Entry[],
  activeKey: string,
  limit = INLINE_TAB_LIMIT
): TabRow<Entry> => {
  if (entries.length <= limit) {
    return { inline: entries, overflow: [] };
  }
  const leading = entries.slice(0, limit);
  const active = entries.find((entry) => entry.key === activeKey);
  const inline =
    active === undefined || leading.includes(active)
      ? leading
      : [...leading.slice(0, limit - 1), active];
  return {
    inline,
    overflow: entries.filter((entry) => !inline.includes(entry)),
  };
};

export interface TabFit {
  readonly available: number;
  readonly gap: number;
  readonly more: number;
  readonly widths: ReadonlyMap<string, number>;
}

const rowWidth = <Entry extends Keyed>(row: TabRow<Entry>, fit: TabFit) => {
  const items = [
    ...row.inline.map((entry) => fit.widths.get(entry.key) ?? 0),
    ...(row.overflow.length === 0 ? [] : [fit.more]),
  ];
  return (
    items.reduce((total, width) => total + width, 0) +
    fit.gap * Math.max(items.length - 1, 0)
  );
};

export const fitTabRow = <Entry extends Keyed>(
  entries: readonly Entry[],
  activeKey: string,
  fit: TabFit,
  limit = INLINE_TAB_LIMIT
): TabRow<Entry> => {
  const most = Math.min(entries.length, limit);
  for (let count = most; count > 1; count -= 1) {
    const row = tabRow(entries, activeKey, count);
    if (rowWidth(row, fit) <= fit.available) {
      return row;
    }
  }
  return tabRow(entries, activeKey, 1);
};

export const panelKey = (panel: ConversationPanel) =>
  panel.kind === "canvas" || panel.kind === "list"
    ? `${panel.kind}:${panel.fileId}`
    : panel.kind;
