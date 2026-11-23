import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { Conversation } from "@avazal/schema/chat/chat";
import type {
  SidebarFilter,
  SidebarSort,
} from "@avazal/schema/chat/messages/saved";
import {
  missingDefaults,
  SHOWN_SECTION_TYPES,
  type SidebarSection,
  type SidebarSectionType,
} from "@avazal/schema/chat/sidebar/sections";
import {
  SLACK_ACTIVE_WINDOW_MS,
  type SlackSectionSort,
  type SlackSidebarFilter,
  type SlackSidebarPrefs,
} from "@avazal/schema/chat/sidebar/slack-sidebar";
import { isDirect } from "@/chat/directory/chat-directory";

export interface SidebarOptions {
  readonly hideMuted: boolean;
  readonly isApp?: (conversation: Conversation) => boolean;
  readonly now: number;
  readonly show: SidebarFilter;
  readonly slack: SlackSidebarPrefs | null;
  readonly sort: SidebarSort;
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
  slack: null,
  sort: "alphabetical",
  title: (conversation) => conversation.name ?? "",
};

const LABELS: Partial<Record<SidebarSectionType, string>> = {
  stars: "Starred",
  channels: "Channels",
  direct_messages: "Direct messages",
  slack_connect: "External connections",
  recent_apps: "Apps",
};

export const sectionLabel = (section: Pick<SidebarSection, "name" | "type">) =>
  LABELS[section.type] ?? section.name ?? "Untitled";

const HIDDEN_WHEN_EMPTY: ReadonlySet<SidebarSectionType> = new Set([
  "stars",
  "slack_connect",
  "recent_apps",
]);

const latestOf = (row: SidebarRow) =>
  row.conversation.latestMessageAt?.getTime() ?? 0;

type Compare = (left: SidebarRow, right: SidebarRow) => number;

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

const activityOf = (row: SidebarRow) =>
  row.activeAt === undefined ? latestOf(row) : (row.activeAt?.getTime() ?? 0);

const nothingStored = (row: SidebarRow) =>
  row.conversation.latestMessageAt === null && !row.activeAt;

const recentlyActive = (row: SidebarRow, now: number) =>
  nothingStored(row) || activityOf(row) > now - SLACK_ACTIVE_WINDOW_MS;

const byTitle =
  (title: SidebarOptions["title"]): Compare =>
  (left, right) =>
    title(left.conversation).localeCompare(title(right.conversation));

const byRecent: Compare = (left, right) => activityOf(right) - activityOf(left);

const byPriority: Compare = (left, right) =>
  right.mentions - left.mentions ||
  Number(hasUnread(right)) - Number(hasUnread(left)) ||
  byRecent(left, right);

const SLACK_SORTS: Record<
  SlackSectionSort,
  (title: SidebarOptions["title"]) => Compare
> = {
  alphabetical: byTitle,
  recent: () => byRecent,
  priority: () => byPriority,
};

const mentionsFirst: Compare = (left, right) =>
  Number(right.mentions > 0) - Number(left.mentions > 0);

const sorterFor = (
  section: SidebarSection,
  options: SidebarOptions
): Compare => {
  if (options.sort === "recent") {
    return (left, right) => latestOf(right) - latestOf(left);
  }
  if (options.sort === "alphabetical") {
    return byTitle(options.title);
  }
  const order = SLACK_SORTS[section.sort ?? "alphabetical"](options.title);
  return options.slack?.boostMentions === false
    ? order
    : (left, right) => mentionsFirst(left, right) || order(left, right);
};

const SLACK_DEFAULT: SlackSidebarPrefs = { filter: "active", hideMuted: false };

const effectiveFilter = ({
  hideMuted,
  show,
  slack,
}: SidebarOptions): SlackSidebarPrefs => {
  if (show !== "slack") {
    return { filter: show, hideMuted };
  }
  const prefs = slack ?? SLACK_DEFAULT;
  return { filter: prefs.filter, hideMuted: hideMuted || prefs.hideMuted };
};

const sectionFilter = (
  section: SidebarSection,
  options: SidebarOptions,
  fallback: SlackSidebarFilter
) =>
  options.show === "slack" && section.filter !== undefined
    ? section.filter
    : fallback;

const KEEPS: Record<
  SlackSidebarFilter,
  (row: SidebarRow, now: number) => boolean
> = {
  all: () => true,
  active: (row, now) => hasUnread(row) || recentlyActive(row, now),
  unreads: hasUnread,
  mentions: hasUnread,
};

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
  types: ReadonlySet<SidebarSectionType>,
  isApp: (conversation: Conversation) => boolean
): SidebarSectionType => {
  if (!isDirect(row.conversation)) {
    return row.conversation.shared !== "none" && types.has("slack_connect")
      ? "slack_connect"
      : "channels";
  }
  return types.has("recent_apps") && isApp(row.conversation)
    ? "recent_apps"
    : "direct_messages";
};

const placeRows = (
  sections: readonly SidebarSection[],
  rows: readonly SidebarRow[],
  isApp: (conversation: Conversation) => boolean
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
      (section) => section.type === homeOf(row, types, isApp)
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
  const { filter, hideMuted } = effectiveFilter(options);
  const placed = placeRows(
    shown,
    rows.filter((row) => visible(row, activeId, hideMuted)),
    options.isApp ?? (() => false)
  );
  return shown.flatMap((section) => {
    const keeps = KEEPS[sectionFilter(section, options, filter)];
    const all = (placed.get(section.id) ?? []).filter(
      (row) => pinned.has(row.conversation.id) || keeps(row, options.now)
    );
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
        rows: sectionRows.toSorted(sorterFor(section, options)),
      },
    ];
  });
};

export const jumpKey = (row: SidebarRow) =>
  `${row.conversation.id}:${latestOf(row)}`;

const newestOf = (rows: readonly SidebarRow[]) =>
  rows.reduce<SidebarRow | null>(
    (newest, row) =>
      newest === null || latestOf(row) > latestOf(newest) ? row : newest,
    null
  )?.conversation.id ?? null;

export const newestUnreadId = (
  rows: readonly SidebarRow[],
  shown: ReadonlySet<string>,
  visited: ReadonlySet<string> = new Set()
) => {
  const unread = rows.filter(
    (row) => row.unread > 0 && !row.muted && !shown.has(row.conversation.id)
  );
  return (
    newestOf(unread.filter((row) => !visited.has(jumpKey(row)))) ??
    newestOf(unread)
  );
};
