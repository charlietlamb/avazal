import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useSyncExternalStore } from "react";
import {
  createListeners,
  createStore,
  useStore,
} from "@/lib/storage/external-store";
import { storedSchema } from "@/lib/storage/stored-schema";
import {
  closeTab,
  fillTab,
  navigateTab,
  openTab,
  replaceTab,
} from "@/tabs/bar/tab-list";
import {
  blankTab,
  isBlankTab,
  isChatTab,
  type OpenTab,
  OpenTabs,
  type Section,
  sectionTab,
  type ThreadTab,
} from "@/tabs/store/tab-schema";

const EMPTY: readonly OpenTab[] = [];
const stored = storedSchema("avazal:tabs:v1", OpenTabs, EMPTY);
const tabListeners = createListeners();
let cache: readonly OpenTab[] | null = null;
let persisting = true;
let pending: { readonly from: string; readonly to: string } | null = null;
let filling: string | null = null;
const shownBlank = createStore<string | null>(null);
let current: string | null = null;
const dismissed = createStore<string | null>(null);

const snapshot = () => {
  cache ??= stored.read();
  return cache;
};

type TabMove = (from: string, to: string | null) => void;
const moveListeners = new Set<TabMove>();

/* Tells state that belongs to a tab (its split panes) when the tab becomes
   another place in the same slot, or closes (to is null). */
export const watchTabMoves = (listener: TabMove) => {
  moveListeners.add(listener);
  return () => {
    moveListeners.delete(listener);
  };
};

const reportMoves = (before: readonly OpenTab[], after: readonly OpenTab[]) => {
  const kept = new Set(after.map((tab) => tab.id));
  const known = new Set(before.map((tab) => tab.id));
  before.forEach((tab, index) => {
    if (kept.has(tab.id)) {
      return;
    }
    const next = after[index];
    const to = next !== undefined && !known.has(next.id) ? next.id : null;
    for (const listener of moveListeners) {
      listener(tab.id, to);
    }
  });
};

const write = (tabs: readonly OpenTab[]) => {
  if (tabs === cache) {
    return;
  }
  const before = cache ?? [];
  cache = tabs;
  reportMoves(before, tabs);
  if (persisting) {
    stored.write(tabs);
  }
  const blank = shownBlank.get();
  if (blank !== null && !tabs.some((tab) => tab.id === blank)) {
    shownBlank.set(null);
  }
  tabListeners.notify();
};

const subscribe = tabListeners.subscribe;

const place = (tab: OpenTab, replace: boolean) => {
  const target = filling;
  const alreadyOpen = snapshot().some((open) => open.id === tab.id);
  if (target !== null && target !== tab.id && alreadyOpen) {
    return;
  }
  if (target === null || target === tab.id) {
    write(
      replace ? navigateTab(snapshot(), current, tab) : openTab(snapshot(), tab)
    );
    return;
  }
  filling = null;
  write(fillTab(snapshot(), target, tab));
};

export const useDismissedTab = () => useStore(dismissed);

export const useShownBlankTab = () => useStore(shownBlank);

export const openBlankTab = () => {
  const tab = blankTab();
  write(openTab(snapshot(), tab));
  shownBlank.set(tab.id);
};

export const showNewTab = () => {
  const open = snapshot().find(isBlankTab);
  if (open === undefined) {
    openBlankTab();
  } else {
    shownBlank.set(open.id);
  }
};

export const setBlankTabMode = (id: string, mode: "run" | undefined) => {
  const tabs = snapshot();
  const index = tabs.findIndex((tab) => tab.id === id);
  const tab = tabs[index];
  if (tab !== undefined && isBlankTab(tab) && tab.mode !== mode) {
    write(tabs.with(index, { ...tab, mode }));
  }
};

export const showBlankTab = (id: string) => shownBlank.set(id);

export const hideBlankTab = () => shownBlank.set(null);

export const beforeNavigate = () => fillBlankTab();

export const afterNavigate = () => {
  dismissed.set(null);
  const target = filling;
  if (target !== null) {
    setTimeout(() => dropUnfilledBlank(target), 0);
  }
};

const dropUnfilledBlank = (target: string) => {
  if (filling === target) {
    filling = null;
    write(snapshot().filter((tab) => tab.id !== target));
  }
};

const fillBlankTab = () => {
  const target = shownBlank.get();
  if (target === null) {
    return;
  }
  shownBlank.set(null);
  filling = target;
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

export const shownTab = () => shownBlank.get() ?? current;

export const openInNewTab = (tab: OpenTab) => place(tab, false);

export const rememberOpenTab = (tab: OpenTab) => place(tab, true);

export const ensureTab = (tab: OpenTab, remember: (tab: OpenTab) => void) => {
  dismissed.set(null);
  remember(tab);
};

const dismissCurrent = (tabs: readonly OpenTab[]) => {
  if (current !== null && !tabs.some((tab) => tab.id === current)) {
    dismissed.set(current);
  }
  write(tabs);
};

export const openTabs = () => snapshot();

export const previewTabs = (tabs: readonly OpenTab[]) => {
  persisting = false;
  write(tabs);
};

export const forgetTabsWhere = (gone: (tab: OpenTab) => boolean) => {
  const tabs = snapshot();
  const kept = tabs.filter((tab) => !gone(tab));
  if (kept.length !== tabs.length) {
    write(kept);
  }
};

export const forgetUnavailableWorkspaceTabs = (
  workspaceIds: ReadonlySet<ChatWorkspaceId>
) =>
  forgetTabsWhere(
    (tab) => isChatTab(tab) && !workspaceIds.has(tab.workspaceId)
  );

export const forgetTab = (id: string) => {
  const { tabs, next } = closeTab(snapshot(), id);
  dismissCurrent(tabs);
  return next;
};

/* Going back from a tab (an email to its list) turns it into the place it
   came from, in the same slot, so its split panes stay with it. */
export const returnTab = (from: string, to: OpenTab) => {
  const tabs = snapshot();
  if (!tabs.some((tab) => tab.id === from)) {
    return;
  }
  write(
    tabs.some((tab) => tab.id === to.id)
      ? tabs.filter((tab) => tab.id !== from)
      : replaceTab(tabs, from, to)
  );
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
  sent: [sectionTab("sent")],
  scheduled: [sectionTab("scheduled")],
  calendar: [sectionTab("calendar")],
};

const serverSnapshot = (section: Section | null): readonly OpenTab[] =>
  section === null ? EMPTY : SECTION_SNAPSHOTS[section];

export function useOpenTabs(section: Section | null = null) {
  return useSyncExternalStore(subscribe, snapshot, () =>
    serverSnapshot(section)
  );
}
