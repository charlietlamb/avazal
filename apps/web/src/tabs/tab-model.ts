import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { DocumentId } from "@avazal/schema/documents";
import { Schema } from "effect";

export const MAX_TABS = 24;

export const ThreadTab = Schema.Struct({
  id: Schema.String,
  subject: Schema.String,
  from: Schema.String,
  fromEmail: Schema.String,
});
export type ThreadTab = typeof ThreadTab.Type;

export const Section = Schema.Literal(
  "drafts",
  "scheduled",
  "rescue",
  "calendar"
);
export type Section = typeof Section.Type;

export const SectionTab = Schema.Struct({
  id: Section,
  kind: Schema.Literal("section"),
});
export type SectionTab = typeof SectionTab.Type;

export const ChatTabGlyph = Schema.Literal(
  "channel",
  "private",
  "person",
  "group"
);
export type ChatTabGlyph = typeof ChatTabGlyph.Type;

export const ChatTab = Schema.Struct({
  id: ConversationId,
  kind: Schema.Literal("chat"),
  workspaceId: ChatWorkspaceId,
  title: Schema.String,
  glyph: ChatTabGlyph,
  image: Schema.NullOr(Schema.String),
});
export type ChatTab = typeof ChatTab.Type;

export const DocumentTab = Schema.Struct({
  id: DocumentId,
  kind: Schema.Literal("document"),
  title: Schema.String,
});
export type DocumentTab = typeof DocumentTab.Type;

export const HomeTab = Schema.Struct({
  id: Schema.Literal("home:chat", "home:mail", "home:files"),
  kind: Schema.Literal("home"),
});
export type HomeTab = typeof HomeTab.Type;

export const BlankTab = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literal("blank"),
});
export type BlankTab = typeof BlankTab.Type;

export const SettingsTab = Schema.Struct({
  id: Schema.Literal("settings"),
  kind: Schema.Literal("settings"),
  section: Schema.String,
});
export type SettingsTab = typeof SettingsTab.Type;

export const OpenTab = Schema.Union(
  SectionTab,
  SettingsTab,
  ChatTab,
  ThreadTab,
  HomeTab,
  DocumentTab,
  BlankTab
);
export type OpenTab = typeof OpenTab.Type;

export const ThreadTabs = Schema.Array(OpenTab);

export const CHAT_HOME_TAB: HomeTab = { id: "home:chat", kind: "home" };
export const MAIL_HOME_TAB: HomeTab = { id: "home:mail", kind: "home" };
export const FILES_HOME_TAB: HomeTab = { id: "home:files", kind: "home" };

export type MenuTab = OpenTab;

export const menuTabs = (tabs: readonly OpenTab[]): readonly MenuTab[] => tabs;

export const sectionTab = (id: Section): SectionTab => ({
  id,
  kind: "section",
});

export const isSectionTab = (tab: MenuTab): tab is SectionTab =>
  "kind" in tab && tab.kind === "section";

export const isChatTab = (tab: MenuTab): tab is ChatTab =>
  "kind" in tab && tab.kind === "chat";

export const isHomeTab = (tab: MenuTab): tab is HomeTab =>
  "kind" in tab && tab.kind === "home";

export const isChatHomeTab = (tab: MenuTab): tab is HomeTab =>
  isHomeTab(tab) && tab.id === CHAT_HOME_TAB.id;

export const isMailHomeTab = (tab: MenuTab): tab is HomeTab =>
  isHomeTab(tab) && tab.id === MAIL_HOME_TAB.id;

export const isFilesHomeTab = (tab: MenuTab): tab is HomeTab =>
  isHomeTab(tab) && tab.id === FILES_HOME_TAB.id;

export const isDocumentTab = (tab: MenuTab): tab is DocumentTab =>
  "kind" in tab && tab.kind === "document";

export const isBlankTab = (tab: MenuTab): tab is BlankTab =>
  "kind" in tab && tab.kind === "blank";

export const isSettingsTab = (tab: MenuTab): tab is SettingsTab =>
  "kind" in tab && tab.kind === "settings";

export const settingsTab = (section: string): SettingsTab => ({
  id: "settings",
  kind: "settings",
  section,
});

export const blankTab = (): BlankTab => ({
  id: `blank:${crypto.randomUUID()}`,
  kind: "blank",
});

export const isThreadTab = (tab: MenuTab): tab is ThreadTab => !("kind" in tab);

const sameTab = (current: OpenTab, next: OpenTab) => {
  if (isThreadTab(current) && isThreadTab(next)) {
    return current.subject === next.subject && current.from === next.from;
  }
  if (isChatTab(current) && isChatTab(next)) {
    return current.title === next.title && current.glyph === next.glyph;
  }
  if (isDocumentTab(current) && isDocumentTab(next)) {
    return current.title === next.title;
  }
  if (isSettingsTab(current) && isSettingsTab(next)) {
    return current.section === next.section;
  }
  return current.id === next.id;
};

export const openTab = (
  tabs: readonly OpenTab[],
  tab: OpenTab
): readonly OpenTab[] => {
  const index = tabs.findIndex((candidate) => candidate.id === tab.id);
  if (index !== -1) {
    const current = tabs[index];
    return current !== undefined && sameTab(current, tab)
      ? tabs
      : tabs.with(index, tab);
  }
  return [...tabs, tab].slice(-MAX_TABS);
};

export const fillTab = (
  tabs: readonly OpenTab[],
  fromId: string,
  tab: OpenTab
): readonly OpenTab[] => {
  if (tabs.some((candidate) => candidate.id === tab.id)) {
    return openTab(
      tabs.filter((candidate) => candidate.id !== fromId),
      tab
    );
  }
  const index = tabs.findIndex((candidate) => candidate.id === fromId);
  return index === -1 ? openTab(tabs, tab) : tabs.with(index, tab);
};

export const closeTab = (
  tabs: readonly OpenTab[],
  id: string
): { readonly tabs: readonly OpenTab[]; readonly next: OpenTab | null } => {
  const index = tabs.findIndex((tab) => tab.id === id);
  if (index === -1) {
    return { tabs, next: null };
  }
  const remaining = tabs.toSpliced(index, 1);
  return {
    tabs: remaining,
    next: remaining[index] ?? remaining[index - 1] ?? null,
  };
};

export const replaceTab = (
  tabs: readonly OpenTab[],
  fromId: string,
  tab: OpenTab
): readonly OpenTab[] => {
  const index = tabs.findIndex((candidate) => candidate.id === fromId);
  if (index === -1 || tabs.some((candidate) => candidate.id === tab.id)) {
    return openTab(tabs, tab);
  }
  return tabs.with(index, tab);
};

const replaceable = (from: OpenTab | undefined, tab: OpenTab) =>
  from !== undefined &&
  !isHomeTab(from) &&
  !isBlankTab(from) &&
  tabGroup(from) === tabGroup(tab);

export const navigateTab = (
  tabs: readonly OpenTab[],
  fromId: string | null,
  tab: OpenTab
): readonly OpenTab[] => {
  const from = tabs.find((candidate) => candidate.id === fromId);
  return replaceable(from, tab) && from !== undefined
    ? replaceTab(tabs, from.id, tab)
    : openTab(tabs, tab);
};

export const stepTab = (
  tabs: readonly OpenTab[],
  currentId: string | null,
  delta: 1 | -1
): OpenTab | null | undefined => {
  const stops = [null, ...tabs];
  const index = Math.max(
    0,
    stops.findIndex((tab) => (tab?.id ?? null) === currentId)
  );
  const next = stops[Math.min(stops.length - 1, Math.max(0, index + delta))];
  return next === undefined || (next?.id ?? null) === currentId
    ? undefined
    : next;
};

export const TAB_MIN_WIDTH = 104;
export const TAB_GAP = 6;
const NEW_TAB_BUTTON = 28;
const OVERFLOW_TILE_WIDTH = 48;
const WITHOUT_MENU = NEW_TAB_BUTTON + TAB_GAP;
const WITH_MENU = WITHOUT_MENU + OVERFLOW_TILE_WIDTH + TAB_GAP;

const slotsAfter = (width: number, reserved: number) =>
  Math.max(
    0,
    Math.floor((width - reserved + TAB_GAP) / (TAB_MIN_WIDTH + TAB_GAP))
  );

export const slotsBesideMenu = (width: number) => slotsAfter(width, WITH_MENU);

export const tabCapacity = (width: number, count: number) => {
  if (count <= slotsAfter(width, WITHOUT_MENU)) {
    return count;
  }
  return Math.max(Math.min(count, 1), slotsBesideMenu(width));
};

export const shownRange = (
  count: number,
  capacity: number,
  activeIndex: number,
  anchor = 0
): { readonly start: number; readonly end: number } => {
  if (count <= capacity) {
    return { start: 0, end: count };
  }
  if (capacity <= 0) {
    return { start: 0, end: 0 };
  }
  const kept = Math.min(Math.max(anchor, 0), count - capacity);
  if (
    activeIndex < 0 ||
    (activeIndex >= kept && activeIndex < kept + capacity)
  ) {
    return { start: kept, end: kept + capacity };
  }
  const start =
    activeIndex < kept
      ? activeIndex
      : Math.min(activeIndex, count - 1) - capacity + 1;
  return { start, end: start + capacity };
};

export type TabGroup = "Chat" | "Mail" | "Calendar" | "Files" | "Settings";

export const TAB_GROUPS: readonly TabGroup[] = [
  "Chat",
  "Mail",
  "Calendar",
  "Files",
  "Settings",
];

export const tabGroup = (tab: MenuTab): TabGroup => {
  if (isSettingsTab(tab)) {
    return "Settings";
  }
  if (isDocumentTab(tab) || isFilesHomeTab(tab)) {
    return "Files";
  }
  if (isChatTab(tab) || isChatHomeTab(tab) || isBlankTab(tab)) {
    return "Chat";
  }
  return isSectionTab(tab) && tab.id === "calendar" ? "Calendar" : "Mail";
};
