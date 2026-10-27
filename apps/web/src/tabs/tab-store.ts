import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { Option, Schema } from "effect";
import { useSyncExternalStore } from "react";
import {
  type ChatTab,
  closeTab,
  isChatTab,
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
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const rememberTab = (tab: ThreadTab) => {
  const swap = pending?.to === tab.id ? pending : null;
  if (swap !== null) {
    pending = null;
  }
  write(
    swap === null
      ? openTab(snapshot(), tab)
      : replaceTab(snapshot(), swap.from, tab)
  );
};

export const replaceTabOnOpen = (from: string, to: string | null) => {
  pending = to === null || to === from ? null : { from, to };
};

export const openInNewTab = (tab: OpenTab) => write(openTab(snapshot(), tab));

export const rememberChatTab = (tab: ChatTab) => openInNewTab(tab);

export const rememberSection = (id: Section) =>
  write(openTab(snapshot(), sectionTab(id)));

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
  write(tabs);
  return next;
};

export const keepOnlyTab = (id: string | null) =>
  write(snapshot().filter((tab) => tab.id === id));

export const closeTabsRightOf = (id: string) => {
  const index = snapshot().findIndex((tab) => tab.id === id);
  if (index !== -1) {
    write(snapshot().slice(0, index + 1));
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
