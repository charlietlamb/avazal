export const TAB_MIN_WIDTH = 104;
export const TAB_GAP = 4;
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
