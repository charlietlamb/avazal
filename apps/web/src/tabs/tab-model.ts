import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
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

export const OpenTab = Schema.Union(SectionTab, ChatTab, ThreadTab);
export type OpenTab = typeof OpenTab.Type;

export const ThreadTabs = Schema.Array(OpenTab);

export const sectionTab = (id: Section): SectionTab => ({
  id,
  kind: "section",
});

export const isSectionTab = (tab: OpenTab): tab is SectionTab =>
  "kind" in tab && tab.kind === "section";

export const isChatTab = (tab: OpenTab): tab is ChatTab =>
  "kind" in tab && tab.kind === "chat";

const isThreadTab = (tab: OpenTab): tab is ThreadTab => !("kind" in tab);

const sameTab = (current: OpenTab, next: OpenTab) => {
  if (isThreadTab(current) && isThreadTab(next)) {
    return current.subject === next.subject && current.from === next.from;
  }
  if (isChatTab(current) && isChatTab(next)) {
    return current.title === next.title && current.glyph === next.glyph;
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
  tab: ThreadTab
): readonly OpenTab[] => {
  const index = tabs.findIndex((candidate) => candidate.id === fromId);
  if (index === -1 || tabs.some((candidate) => candidate.id === tab.id)) {
    return openTab(tabs, tab);
  }
  return tabs.with(index, tab);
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
const STRIP_BUTTON = 28;

export const tabSlots = (width: number, buttons: number) =>
  Math.max(
    0,
    Math.floor(
      (width - buttons * (STRIP_BUTTON + TAB_GAP) + TAB_GAP) /
        (TAB_MIN_WIDTH + TAB_GAP)
    )
  );

export const tabCapacity = (width: number, count: number) => {
  const withoutMenu = tabSlots(width, 1);
  if (count <= withoutMenu) {
    return count;
  }
  return Math.max(Math.min(count, 1), tabSlots(width, 2));
};

export const shownRange = (
  count: number,
  capacity: number,
  activeIndex: number
): { readonly start: number; readonly end: number } => {
  if (count <= capacity) {
    return { start: 0, end: count };
  }
  if (capacity <= 0) {
    return { start: 0, end: 0 };
  }
  const start =
    activeIndex < capacity
      ? 0
      : Math.min(activeIndex, count - 1) - capacity + 1;
  return { start, end: start + capacity };
};
