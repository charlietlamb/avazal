export const READING_LINE = 120;

export interface ReadingPosition {
  readonly atBottom: boolean;
  readonly tops: readonly number[];
}

export function pickActiveSection({ atBottom, tops }: ReadingPosition) {
  if (atBottom) {
    return tops.length - 1;
  }
  const passed = tops.findLastIndex((top) => top <= READING_LINE);
  return Math.max(passed, 0);
}
