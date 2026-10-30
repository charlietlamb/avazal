import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Option, Schema } from "effect";
import { useSyncExternalStore } from "react";
import {
  blankTab,
  closeTab,
  fillTab,
  insertTabAfter,
  isChatTab,
  navigateTab,
  type OpenTab,
  openTab,
  replaceTab,
  type Section,
  sectionTab,
  type ThreadTab,
  ThreadTabs,
} from "@/tabs/tab-model";

const STORAGE_KEY = "avazal:tabs:v1";
const EMPTY: readonly OpenTab[] = [];
const decodeTabs = Schema.decodeUnknownOption(Schema.parseJson(ThreadTabs));
const listeners = new Set<() => void>();
let cache: readonly OpenTab[] | null = null;
let persisting = true;
let pending: { readonly from: string; readonly to: string } | null = null;
let filling: string | null = null;
let shownBlank: string | null = null;
let current: string | null = null;
let dismissed: string | null = null;
const pageListeners = new Set<() => void>();

const readStored = (): readonly OpenTab[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null
      ? EMPTY
      : Option.getOrElse(decodeTabs(stored), () => EMPTY);
  } catch {
    return EMPTY;
  }
};

const snapshot = () => {
  cache ??= readStored();
  return cache;
};

const persist = (tabs: readonly OpenTab[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
    return true;
  } catch {
    return false;
  }
};

const write = (tabs: readonly OpenTab[]) => {
  if (tabs === cache) {
    return;
  }
  cache = tabs;
  if (persisting) {
    persist(tabs);
  }
  if (shownBlank !== null && !tabs.some((tab) => tab.id === shownBlank)) {
    showBlank(null);
  }
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const place = (tab: OpenTab, replace: boolean) => {
  const target = filling;
  if (target === null || target === tab.id) {
    write(
      replace ? navigateTab(snapshot(), current, tab) : openTab(snapshot(), tab)
    );
    return;
  }
  filling = null;
  write(fillTab(snapshot(), target, tab));
};

const notifyPage = () => {
  for (const listener of pageListeners) {
    listener();
  }
};

const showBlank = (id: string | null) => {
  if (id === shownBlank) {
    return;
  }
  shownBlank = id;
  notifyPage();
};

const dismiss = (id: string | null) => {
  if (id === dismissed) {
    return;
  }
  dismissed = id;
  notifyPage();
};

export const useDismissedTab = () =>
  useSyncExternalStore(
    subscribePage,
    () => dismissed,
    () => null
  );

const subscribePage = (listener: () => void) => {
  pageListeners.add(listener);
  return () => pageListeners.delete(listener);
};

export const useShownBlankTab = () =>
  useSyncExternalStore(
    subscribePage,
    () => shownBlank,
    () => null
  );

export const openBlankTab = (afterId: string | null) => {
  const tab = blankTab();
  write(insertTabAfter(snapshot(), tab, afterId));
  showBlank(tab.id);
};

export const showBlankTab = (id: string) => showBlank(id);

export const hideBlankTab = () => showBlank(null);

export const beforeNavigate = () => fillBlankTab();

export const afterNavigate = () => dismiss(null);

const fillBlankTab = () => {
  const target = shownBlank;
  if (target === null) {
    return;
  }
  showBlank(null);
  filling = target;
  setTimeout(() => {
    if (filling === target) {
      filling = null;
      write(snapshot().filter((tab) => tab.id !== target));
    }
  }, 0);
};

export const rememberTab = (tab: ThreadTab) => {
  const swap = pending?.to === tab.id ? pending : null;
  if (swap !== null) {
    pending = null;
  }
  if (swap === null) {
    place(tab, true);
    return;
  }
  write(replaceTab(snapshot(), swap.from, tab));
};

export const replaceTabOnOpen = (from: string, to: string | null) => {
  pending = to === null || to === from ? null : { from, to };
};

export const setCurrentTab = (id: string) => {
  current = id;
};

export const openInNewTab = (tab: OpenTab) => place(tab, false);

export const rememberOpenTab = (tab: OpenTab) => place(tab, true);

export const ensureTab = (tab: OpenTab, remember: (tab: OpenTab) => void) => {
  dismiss(null);
  remember(tab);
};

const dismissCurrent = (tabs: readonly OpenTab[]) => {
  if (current !== null && !tabs.some((tab) => tab.id === current)) {
    dismiss(current);
  }
  write(tabs);
};

export const openTabs = () => snapshot();

export const previewTabs = (tabs: readonly OpenTab[]) => {
  persisting = false;
  write(tabs);
};

export const forgetUnavailableWorkspaceTabs = (
  workspaceIds: ReadonlySet<ChatWorkspaceId>
) => {
  const tabs = snapshot();
  const kept = tabs.filter(
    (tab) => !isChatTab(tab) || workspaceIds.has(tab.workspaceId)
  );
  if (kept.length !== tabs.length) {
    write(kept);
  }
};

export const forgetTab = (id: string) => {
  const { tabs, next } = closeTab(snapshot(), id);
  dismissCurrent(tabs);
  return next;
};

export const keepOnlyTab = (id: string | null) =>
  dismissCurrent(snapshot().filter((tab) => tab.id === id));

export const closeTabsRightOf = (id: string) => {
  const index = snapshot().findIndex((tab) => tab.id === id);
  if (index !== -1) {
    dismissCurrent(snapshot().slice(0, index + 1));
  }
};

const SECTION_SNAPSHOTS: Record<Section, readonly OpenTab[]> = {
  drafts: [sectionTab("drafts")],
  scheduled: [sectionTab("scheduled")],
  rescue: [sectionTab("rescue")],
  calendar: [sectionTab("calendar")],
};

const serverSnapshot = (section: Section | null): readonly OpenTab[] =>
  section === null ? EMPTY : SECTION_SNAPSHOTS[section];

export function useOpenTabs(section: Section | null = null) {
  return useSyncExternalStore(subscribe, snapshot, () =>
    serverSnapshot(section)
  );
}
