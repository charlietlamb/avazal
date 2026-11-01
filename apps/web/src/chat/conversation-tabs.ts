import type { ConversationTab } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { MAX_TAB_TITLES, type TabTitles } from "@avazal/schema/chat-surfaces";
import type { ConversationPanel } from "@/chat/chat-view";

export interface TabEntry {
  readonly count: number | null;
  readonly key: string;
  readonly label: string;
  readonly panel: ConversationPanel;
}

export interface TabRow {
  readonly inline: readonly TabEntry[];
  readonly overflow: readonly TabEntry[];
}

const INLINE_TAB_LIMIT = 10;

const FALLBACK_LABELS = { canvas: "Canvas", list: "List" } as const;

const MESSAGES: TabEntry = {
  key: "messages",
  label: "Messages",
  count: null,
  panel: { kind: "messages" },
};

const FILES: TabEntry = {
  key: "files",
  label: "Files",
  count: null,
  panel: { kind: "files" },
};

const pinsEntry = (count: number): TabEntry => ({
  key: "pins",
  label: "Pins",
  count,
  panel: { kind: "pins" },
});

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

export const conversationTabs = (
  tabs: readonly ConversationTab[],
  pins: { readonly count: number | null } | null,
  titles: TabTitles = {}
): readonly TabEntry[] => {
  const pinned =
    pins !== null && pins.count !== null && pins.count > 0
      ? pinsEntry(pins.count)
      : null;
  const entryOf = (tab: ConversationTab): TabEntry | null => {
    if (isFileTab(tab)) {
      return {
        key: `${tab.kind}:${tab.fileId}`,
        label: fileLabel(tab, titles, tab.fileId),
        count: null,
        panel: { kind: tab.kind, fileId: tab.fileId },
      };
    }
    if (tab.kind === "files") {
      return FILES;
    }
    return tab.kind === "pins" ? pinned : null;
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
  const unplaced = [FILES, pinned].flatMap((entry) =>
    entry === null || seen.has(entry.key) ? [] : [entry]
  );
  return [MESSAGES, ...unplaced, ...ordered];
};

export const tabRow = (
  entries: readonly TabEntry[],
  activeKey: string,
  limit = INLINE_TAB_LIMIT
): TabRow => {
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

export const panelKey = (panel: ConversationPanel) =>
  panel.kind === "canvas" || panel.kind === "list"
    ? `${panel.kind}:${panel.fileId}`
    : panel.kind;
