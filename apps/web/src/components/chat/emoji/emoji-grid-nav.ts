export const EMOJI_COLUMNS = 9;

interface GridRow {
  readonly length: number;
  readonly start: number;
}

const gridRows = (sizes: readonly number[]): readonly GridRow[] => {
  const rows: GridRow[] = [];
  let start = 0;
  for (const size of sizes) {
    for (let offset = 0; offset < size; offset += EMOJI_COLUMNS) {
      rows.push({
        start: start + offset,
        length: Math.min(EMOJI_COLUMNS, size - offset),
      });
    }
    start += size;
  }
  return rows;
};

const verticalIndex = (
  rows: readonly GridRow[],
  index: number,
  step: 1 | -1,
  total: number
) => {
  const at = rows.findIndex(
    (row) => index >= row.start && index < row.start + row.length
  );
  const current = rows[at];
  const next = rows[at + step];
  if (current === undefined || next === undefined) {
    return step === 1 ? total - 1 : 0;
  }
  return next.start + Math.min(index - current.start, next.length - 1);
};

export const nextEmojiIndex = (
  sizes: readonly number[],
  index: number,
  key: string
): number | null => {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const clamp = (next: number) => Math.max(0, Math.min(total - 1, next));
  switch (key) {
    case "ArrowRight":
      return clamp(index + 1);
    case "ArrowLeft":
      return clamp(index - 1);
    case "ArrowDown":
      return verticalIndex(gridRows(sizes), index, 1, total);
    case "ArrowUp":
      return verticalIndex(gridRows(sizes), index, -1, total);
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return null;
  }
};
