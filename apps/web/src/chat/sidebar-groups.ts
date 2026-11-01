import type { Conversation } from "@avazal/schema/chat";
import type { SidebarRow } from "@avazal/schema/chat-api";
import {
  DEFAULT_SECTIONS,
  type SidebarSection,
  type SidebarSectionType,
} from "@avazal/schema/chat-sidebar-sections";
import { isDirect } from "@/chat/chat-directory";

export interface SidebarOptions {
  readonly hideMuted: boolean;
  readonly sort: "alphabetical" | "recent";
  readonly title: (conversation: Conversation) => string;
}

export interface SidebarGroup {
  readonly collapsed: boolean;
  readonly label: string;
  readonly rows: readonly SidebarRow[];
  readonly section: SidebarSection;
}

const DEFAULT_OPTIONS: SidebarOptions = {
  hideMuted: false,
  sort: "alphabetical",
  title: (conversation) => conversation.name ?? "",
};

const LABELS: Partial<Record<SidebarSectionType, string>> = {
  stars: "Starred",
  channels: "Channels",
  direct_messages: "Direct messages",
  slack_connect: "External",
};

const SHOWN_TYPES: ReadonlySet<SidebarSectionType> = new Set([
  "stars",
  "standard",
  "slack_connect",
  "channels",
  "direct_messages",
]);

const HIDDEN_WHEN_EMPTY: ReadonlySet<SidebarSectionType> = new Set([
  "stars",
  "slack_connect",
]);

const latestOf = (row: SidebarRow) =>
  row.conversation.latestMessageAt?.getTime() ?? 0;

const sorter =
  ({ sort, title }: SidebarOptions) =>
  (left: SidebarRow, right: SidebarRow) =>
    sort === "recent"
      ? latestOf(right) - latestOf(left)
      : title(left.conversation).localeCompare(title(right.conversation));

const visible = (
  row: SidebarRow,
  activeId: string | null,
  hideMuted: boolean
) =>
  isDirect(row.conversation)
    ? !row.closed
    : row.conversation.id === activeId ||
      !(row.conversation.archived || (hideMuted && row.muted));

const withBuiltIns = (sections: readonly SidebarSection[]) => [
  ...sections.filter((section) => SHOWN_TYPES.has(section.type)),
  ...DEFAULT_SECTIONS.filter(
    (fallback) => !sections.some((section) => section.type === fallback.type)
  ),
];

const homeOf = (
  row: SidebarRow,
  types: ReadonlySet<SidebarSectionType>
): SidebarSectionType => {
  if (row.conversation.shared !== "none" && types.has("slack_connect")) {
    return "slack_connect";
  }
  return isDirect(row.conversation) ? "direct_messages" : "channels";
};

const placeRows = (
  sections: readonly SidebarSection[],
  rows: readonly SidebarRow[]
) => {
  const placed = new Map<string, SidebarRow[]>(
    sections.map((section) => [section.id, []])
  );
  const unplaced = new Map(rows.map((row) => [row.conversation.id, row]));
  for (const section of sections) {
    for (const conversationId of section.conversationIds) {
      const row = unplaced.get(conversationId);
      if (row !== undefined) {
        placed.get(section.id)?.push(row);
        unplaced.delete(conversationId);
      }
    }
  }
  const types = new Set(sections.map((section) => section.type));
  for (const row of unplaced.values()) {
    const home = sections.find(
      (section) => section.type === homeOf(row, types)
    );
    if (home !== undefined) {
      placed.get(home.id)?.push(row);
    }
  }
  return placed;
};

const shownWhenCollapsed = (row: SidebarRow, activeId: string | null) =>
  row.conversation.id === activeId || (row.unread > 0 && !row.muted);

const hidden = (section: SidebarSection, rows: readonly SidebarRow[]) =>
  rows.length === 0 &&
  (HIDDEN_WHEN_EMPTY.has(section.type) || section.conversationIds.length > 0);

export const sidebarGroups = (
  sections: readonly SidebarSection[],
  rows: readonly SidebarRow[],
  activeId: string | null = null,
  options: SidebarOptions = DEFAULT_OPTIONS
): readonly SidebarGroup[] => {
  const shown = withBuiltIns(sections);
  const placed = placeRows(
    shown,
    rows.filter((row) => visible(row, activeId, options.hideMuted))
  );
  const order = sorter(options);
  return shown.flatMap((section) => {
    const all = placed.get(section.id) ?? [];
    if (hidden(section, all)) {
      return [];
    }
    const sectionRows = section.collapsed
      ? all.filter((row) => shownWhenCollapsed(row, activeId))
      : all;
    return [
      {
        section,
        collapsed: section.collapsed,
        label: LABELS[section.type] ?? section.name ?? "Untitled",
        rows: sectionRows.toSorted(order),
      },
    ];
  });
};
