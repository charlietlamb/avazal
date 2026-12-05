import { type ExportRow, rootOf } from "./row";

const ID_SHAPES =
  /github\.com\/[\w.-]+\/[\w.-]+\/(?:pull|issues)\/\d+|linear\.app\/\S+\/issue\/[A-Z][A-Z\d]+-\d+|(?<![\w/-])[A-Z][A-Z\d]{1,9}-\d+\b|(?<![\w&/])#\d+\b/u;
const DEPTHS = [
  ["0", 0],
  ["1", 1],
  ["2-4", 4],
  ["5-9", 9],
  ["10+", Number.POSITIVE_INFINITY],
] as const;
const PERCENTILES = [10, 50, 90, 99] as const;

const hasId = (text: string) => ID_SHAPES.test(text);

const tally = (keys: readonly string[]) => {
  const counts: Record<string, number> = {};
  for (const key of keys) {
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
};

const depthBucket = (replies: number) =>
  DEPTHS.find(([, upTo]) => replies <= upTo)?.[0] ?? "10+";

const percentile = (sorted: readonly number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ??
  0;

export const summarize = (rows: readonly ExportRow[]) => {
  const threads = Map.groupBy(rows, rootOf);
  const lengths = rows.map(({ text }) => text.length).toSorted((a, b) => a - b);
  return {
    messages: rows.length,
    threads: threads.size,
    perChannel: tally(rows.map(({ channel }) => channel)),
    threadDepth: tally(
      [...threads.values()].map((thread) => depthBucket(thread.length - 1))
    ),
    idRate:
      rows.length === 0
        ? 0
        : rows.filter(({ text }) => hasId(text)).length / rows.length,
    length: {
      ...Object.fromEntries(
        PERCENTILES.map((p) => [`p${p}`, percentile(lengths, p)])
      ),
      max: lengths.at(-1) ?? 0,
    },
  };
};
