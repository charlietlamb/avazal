import type { Conversation } from "@avazal/schema/chat";
import type { SidebarRow } from "@avazal/schema/chat-api";
import type { SidebarShow } from "@avazal/schema/chat-saved";
import {
  missingDefaults,
  SHOWN_SECTION_TYPES,
  type SidebarSection,
  type SidebarSectionType,
} from "@avazal/schema/chat-sidebar-sections";
import { isDirect } from "@/chat/chat-directory";

export interface SidebarOptions {
  readonly hideMuted: boolean;
  readonly now: number;
  readonly show: SidebarShow;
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
  now: 0,
  show: "all",
  sort: "alphabetical",
  title: (conversation) => conversation.name ?? "",
};

const LABELS: Partial<Record<SidebarSectionType, string>> = {
  stars: "Starred",
  channels: "Channels",
  direct_messages: "Direct messages",
  slack_connect: "External",
};

export const sectionLabel = (section: Pick<SidebarSection, "name" | "type">) =>
  LABELS[section.type] ?? section.name ?? "Untitled";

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

const ACTIVE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const visible = (
  row: SidebarRow,
  activeId: string | null,
  hideMuted: boolean
) =>
  isDirect(row.conversation)
    ? !row.closed
    : row.conversation.id === activeId ||
      !(row.conversation.archived || (hideMuted && row.muted));

const hasUnread = (row: SidebarRow) =>
  row.mentions > 0 || (row.unread > 0 && !row.muted);

const recentlyActive = (row: SidebarRow, now: number) =>
  latestOf(row) > now - ACTIVE_WINDOW_MS;

const passesShow = (
  row: SidebarRow,
  { now, show }: SidebarOptions,
  pinned: ReadonlySet<string>
) =>
  show === "all" ||
  pinned.has(row.conversation.id) ||
  hasUnread(row) ||
  (show === "active" && recentlyActive(row, now));

const starredIn = (sections: readonly SidebarSection[]) =>
  new Set<string>(
    sections
      .filter((section) => section.type === "stars")
      .flatMap((section) => section.conversationIds)
  );

const withBuiltIns = (sections: readonly SidebarSection[]) => [
  ...sections.filter((section) => SHOWN_SECTION_TYPES.has(section.type)),
  ...missingDefaults(new Set(sections.map((section) => section.type))),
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
  const pinned = starredIn(shown);
  if (activeId !== null) {
    pinned.add(activeId);
  }
  const placed = placeRows(
    shown,
    rows.filter(
      (row) =>
        visible(row, activeId, options.hideMuted) &&
        passesShow(row, options, pinned)
    )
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
        label: sectionLabel(section),
        rows: sectionRows.toSorted(order),
      },
    ];
  });
};
