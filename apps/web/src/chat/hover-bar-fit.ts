const NARROW_ROW_WIDTH = 360;
const SCROLLER_GAP = 4;

export const isNarrowRow = (rowWidth: number) => rowWidth < NARROW_ROW_WIDTH;

export const barDrop = (barTop: number, scrollerTop: number) =>
  Math.max(0, scrollerTop + SCROLLER_GAP - barTop);
