export const ROW_HEIGHT = 76;
const OVERSCAN_ROWS = 8;
const INITIAL_ROWS = 24;

export interface RowWindow {
  readonly end: number;
  readonly start: number;
}

export interface Viewport {
  readonly count: number;
  readonly height: number;
  readonly offset: number;
  readonly scrollTop: number;
}

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export const visibleRows = ({
  count,
  offset,
  scrollTop,
  height,
}: Viewport): RowWindow => {
  const top = scrollTop - offset;
  const first = Math.floor(top / ROW_HEIGHT);
  const last = Math.ceil((top + height) / ROW_HEIGHT);
  return {
    start: clamp(first - OVERSCAN_ROWS, count),
    end: clamp(last + OVERSCAN_ROWS, count),
  };
};

export const initialRows = (count: number): RowWindow => ({
  start: 0,
  end: Math.min(count, INITIAL_ROWS),
});

export const scrollToReveal = (
  index: number,
  { offset, scrollTop, height }: Omit<Viewport, "count">
): number => {
  const top = offset + index * ROW_HEIGHT;
  const bottom = top + ROW_HEIGHT;
  if (top < scrollTop) {
    return top;
  }
  if (bottom > scrollTop + height) {
    return bottom - height;
  }
  return scrollTop;
};

export const sameWindow = (a: RowWindow, b: RowWindow) =>
  a.start === b.start && a.end === b.end;
