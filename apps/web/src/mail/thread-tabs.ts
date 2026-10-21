import { Schema } from "effect";

export const MAX_TABS = 8;

export const ThreadTab = Schema.Struct({
  id: Schema.String,
  subject: Schema.String,
  from: Schema.String,
  fromEmail: Schema.String,
});
export type ThreadTab = typeof ThreadTab.Type;

export const ThreadTabs = Schema.Array(ThreadTab);

export const openTab = (
  tabs: readonly ThreadTab[],
  tab: ThreadTab
): readonly ThreadTab[] => {
  const index = tabs.findIndex((candidate) => candidate.id === tab.id);
  if (index !== -1) {
    const current = tabs[index];
    return current?.subject === tab.subject && current.from === tab.from
      ? tabs
      : tabs.with(index, tab);
  }
  const next = [...tabs, tab];
  return next.length > MAX_TABS ? next.slice(next.length - MAX_TABS) : next;
};

export const closeTab = (
  tabs: readonly ThreadTab[],
  id: string
): { readonly tabs: readonly ThreadTab[]; readonly next: string | null } => {
  const index = tabs.findIndex((tab) => tab.id === id);
  if (index === -1) {
    return { tabs, next: null };
  }
  const remaining = tabs.toSpliced(index, 1);
  const neighbour = remaining[index] ?? remaining[index - 1];
  return { tabs: remaining, next: neighbour?.id ?? null };
};
