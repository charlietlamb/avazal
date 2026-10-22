import type { ThreadTab } from "@/mail/thread-tabs";

export const MIN_TAB_WIDTH = 96;
export const TAB_GAP = 2;
const NEW_TAB_WIDTH = 28;
const MORE_CHIP_WIDTH = 80;

export interface TabRoom {
  readonly count: number;
  readonly fixed: number;
  readonly room: number;
}

const slotsIn = (space: number) =>
  Math.max(1, Math.floor((space + TAB_GAP) / (MIN_TAB_WIDTH + TAB_GAP)));

export const tabSlots = ({ count, fixed, room }: TabRoom) => {
  const space = room - fixed - NEW_TAB_WIDTH - TAB_GAP;
  const all = slotsIn(space);
  return count <= all ? count : slotsIn(space - MORE_CHIP_WIDTH - TAB_GAP);
};

export const fitTabs = (
  tabs: readonly ThreadTab[],
  activeId: string | null,
  slots: number
) => {
  if (tabs.length <= slots) {
    return { visible: tabs, hidden: [] };
  }
  const active = tabs.find((tab) => tab.id === activeId);
  const head = tabs.slice(0, slots);
  const visible =
    active === undefined || head.includes(active)
      ? head
      : [...tabs.filter((tab) => tab !== active).slice(0, slots - 1), active];
  return {
    visible,
    hidden: tabs.filter((tab) => !visible.includes(tab)),
  };
};
