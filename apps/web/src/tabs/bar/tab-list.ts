import { tabGroup } from "@/tabs/bar/tab-group";
import {
  isBlankTab,
  isChatTab,
  isDocumentTab,
  isHomeTab,
  isMailHomeTab,
  isSettingsTab,
  isThreadTab,
  type OpenTab,
} from "@/tabs/store/tab-schema";

export const MAX_TABS = 24;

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

/* The Inbox gives way to the email opened from it, as a mail section does;
   other home tabs stay put. */
const replaceable = (from: OpenTab | undefined, tab: OpenTab) =>
  from !== undefined &&
  (!isHomeTab(from) || isMailHomeTab(from)) &&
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
