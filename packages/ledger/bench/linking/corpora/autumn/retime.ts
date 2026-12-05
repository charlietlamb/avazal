import type { ExportRow } from "./row";

const FRACTION_DIGITS = 6;

const secondsOf = (ts: string) => Number(ts.split(".")[0]);

export const retime = (
  rows: readonly ExportRow[],
  offsetSeconds: number
): ExportRow[] => {
  const stamps = [
    ...new Set(rows.flatMap(({ ts, thread_ts }) => [ts, thread_ts ?? ts])),
  ].toSorted((a, b) => Number(a) - Number(b));
  const shifted = new Map<string, string>();
  const used = new Map<number, number>();
  for (const ts of stamps) {
    const second = secondsOf(ts) - offsetSeconds;
    const sequence = (used.get(second) ?? 0) + 1;
    used.set(second, sequence);
    shifted.set(
      ts,
      `${second}.${String(sequence).padStart(FRACTION_DIGITS, "0")}`
    );
  }
  const shift = (ts: string) => shifted.get(ts) ?? ts;
  return rows.map((row) => ({
    ...row,
    ts: shift(row.ts),
    thread_ts: row.thread_ts === null ? null : shift(row.thread_ts),
  }));
};
