import type { RowSpan } from "@avazal/ui/components/tables/data-table";

export const rowSpans = <Row>(
  rows: readonly Row[],
  keyOf: (row: Row) => string,
  mounted: (key: string) => boolean,
  sizeOf: (key: string) => number
): RowSpan<Row>[] => {
  const spans: RowSpan<Row>[] = [];
  for (const row of rows) {
    const key = keyOf(row);
    const last = spans.at(-1);
    if (mounted(key)) {
      if (last?._tag === "Rows") {
        spans[spans.length - 1] = { _tag: "Rows", rows: [...last.rows, row] };
      } else {
        spans.push({ _tag: "Rows", rows: [row] });
      }
    } else if (last?._tag === "Gap") {
      spans[spans.length - 1] = { ...last, height: last.height + sizeOf(key) };
    } else {
      spans.push({ _tag: "Gap", height: sizeOf(key), key: `gap:${key}` });
    }
  }
  return spans;
};
