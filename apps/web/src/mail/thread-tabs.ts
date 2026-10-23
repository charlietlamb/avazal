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

export const OpenTab = Schema.Union(SectionTab, ThreadTab);
export type OpenTab = typeof OpenTab.Type;

export const ThreadTabs = Schema.Array(OpenTab);

export const sectionTab = (id: Section): SectionTab => ({
  id,
  kind: "section",
});

export const isSectionTab = (tab: OpenTab): tab is SectionTab => "kind" in tab;

const sameTab = (current: OpenTab, next: OpenTab) =>
  isSectionTab(current) || isSectionTab(next)
    ? current.id === next.id
    : current.subject === next.subject && current.from === next.from;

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
