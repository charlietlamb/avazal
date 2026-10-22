const OVERSCAN_ROWS = 8;
const INITIAL_ROWS = 24;

export interface RowWindow {
  readonly end: number;
  readonly start: number;
}

export interface Viewport {
  readonly height: number;
  readonly offset: number;
  readonly scrollTop: number;
}

export const rowOffsets = (heights: readonly number[]): readonly number[] =>
  heights.reduce<number[]>(
    (offsets, height, index) => {
      offsets.push((offsets[index] ?? 0) + height);
      return offsets;
    },
    [0]
  );

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

const rowAt = (offsets: readonly number[], position: number) => {
  let low = 0;
  let high = offsets.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((offsets[middle] ?? 0) <= position) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low;
};

export const visibleRows = (
  offsets: readonly number[],
  { offset, scrollTop, height }: Viewport
): RowWindow => {
  const count = offsets.length - 1;
  const top = scrollTop - offset;
  const first = rowAt(offsets, top);
  const last = rowAt(offsets, top + height) + 1;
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
  offsets: readonly number[],
  index: number,
  { offset, scrollTop, height }: Viewport
): number => {
  const top = offset + (offsets[index] ?? 0);
  const bottom = offset + (offsets[index + 1] ?? offsets[index] ?? 0);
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
