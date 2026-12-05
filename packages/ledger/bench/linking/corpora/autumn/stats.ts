import { Option, Schema } from "effect";
import { existsPrivate, readPrivate, writePrivate } from "../../private-files";
import { CHANNEL_KINDS, Slices } from "./release";
import {
  contentHash,
  decodeLine,
  type ExportRow,
  isSlackTs,
  threadKey,
  withoutOrphans,
} from "./row";

const OUT = `${import.meta.dir}/.private`;
const MESSAGES = "messages.jsonl";
const SUMMARY = "summary.json";
const STATS = "stats.json";
const RELEASED = "stats-released";
const MIN_CELL = 5;
const BASE = 5;
export const MIN_MESSAGES = 1000;
export const MAX_COUNT = 10_000_000;
const SCHEMA_VERSION = 3;
export const UNSAFE =
  "a fixed-shape stats file cannot be written safely for this export";

const REPLIES_PER_THREAD = [
  ["0", 0],
  ["1", 1],
  ["2-4", 4],
  ["5+", Number.POSITIVE_INFINITY],
] as const;
const REPLY_LATENCY = [
  ["under-10m", 599],
  ["10m-1h", 3599],
  ["1h-1d", 86_399],
  ["over-1d", Number.POSITIVE_INFINITY],
] as const;
const LENGTH = [
  ["1-20", 20],
  ["21-200", 200],
  ["201+", Number.POSITIVE_INFINITY],
] as const;
const DROP_BANDS = [0, 1, 5, 20] as const;
export const REFERENCE =
  /(?<![\w/-])[A-Z][A-Z\d]{1,9}-\d{1,6}(?!\d)|linear\.app\/ws-[0-9a-f]{8}\/issue\/|github\.com\/org-[0-9a-f]{8}\/repo-[0-9a-f]{8}\/(?:pull|issues|commit)\/[0-9a-f]|(?<![\w&/])#\d{1,6}(?!\d)|\bsha-[0-9a-f]{8}\b|\[url\]|\[slack-link\]/u;

const Count = Schema.Int.pipe(
  Schema.greaterThanOrEqualTo(MIN_CELL),
  Schema.lessThanOrEqualTo(MAX_COUNT),
  Schema.multipleOf(BASE)
);
const counts = <const K extends string>(
  buckets: readonly (readonly [K, number])[]
) =>
  Schema.Struct(
    Object.fromEntries(buckets.map(([label]) => [label, Count])) as {
      readonly [P in K]: typeof Count;
    }
  );

export const Stats = Schema.Struct({
  schemaVersion: Schema.Literal(SCHEMA_VERSION),
  messages: Count,
  threads: Count,
  replies: Count,
  repliesPerThread: counts(REPLIES_PER_THREAD),
  replyLatency: counts(REPLY_LATENCY),
  lengthChars: counts(LENGTH),
  withReference: Count,
  dropsAtLeastPercent: Schema.Literal(...DROP_BANDS),
});
export type Stats = typeof Stats.Type;

const histogram = <K extends string>(
  buckets: readonly (readonly [K, number])[],
  values: readonly number[]
) =>
  Object.fromEntries(
    buckets.map(([label, upTo], at) => {
      const from =
        at === 0 ? Number.NEGATIVE_INFINITY : (buckets[at - 1]?.[1] ?? 0);
      return [
        label,
        values.filter((value) => value > from && value <= upTo).length,
      ];
    })
  ) as Record<K, number>;

const secondsOf = (ts: string) => Math.floor(Number(ts));

const round = (count: number) => Math.round(count / BASE) * BASE;
const roundAll = <K extends string>(record: Readonly<Record<K, number>>) =>
  Object.fromEntries(
    Object.entries<number>(record).map(([key, count]) => [key, round(count)])
  ) as Record<K, number>;

const dropBand = (slices: Slices) => {
  const lost =
    slices.roots.dropped + slices.replies.dropped + slices.replies.orphaned;
  const read = slices.roots.read + slices.replies.read;
  return DROP_BANDS.findLast((band) => 100 * lost >= band * read) ?? 0;
};

const rawCounts = (rows: readonly ExportRow[]) => {
  const threads = Map.groupBy(rows, threadKey);
  const replies = rows.filter((row) => row.thread_ts !== null);
  const replyCounts = [...threads.values()].map((thread) => thread.length - 1);
  return {
    messages: rows.length,
    threads: threads.size,
    replies: replies.length,
    repliesPerThread: histogram(REPLIES_PER_THREAD, replyCounts),
    aboveBinFloor: [
      replyCounts.filter((count) => count === 3 || count === 4).length,
      replyCounts.filter((count) => count >= 6).length,
    ],
    replyLatency: histogram(
      REPLY_LATENCY,
      replies.map(
        (reply) => secondsOf(reply.ts) - secondsOf(reply.thread_ts ?? reply.ts)
      )
    ),
    lengthChars: histogram(
      LENGTH,
      rows.map(({ text }) => text.length)
    ),
    withReference: rows.filter(({ text }) => REFERENCE.test(text)).length,
  };
};

const margins = (raw: ReturnType<typeof rawCounts>) => [
  raw.messages,
  raw.threads,
  raw.replies,
  ...Object.values<number>(raw.repliesPerThread),
  ...raw.aboveBinFloor,
  ...Object.values<number>(raw.replyLatency),
  ...Object.values<number>(raw.lengthChars),
  raw.withReference,
  raw.messages - raw.withReference,
];

export const statsOf = (rows: readonly ExportRow[], slices: Slices) => {
  const raw = rawCounts(rows);
  return {
    safe: margins(raw).every((count) => count >= MIN_CELL),
    stats: {
      schemaVersion: SCHEMA_VERSION,
      messages: round(raw.messages),
      threads: round(raw.threads),
      replies: round(raw.replies),
      repliesPerThread: roundAll(raw.repliesPerThread),
      replyLatency: roundAll(raw.replyLatency),
      lengthChars: roundAll(raw.lengthChars),
      withReference: round(raw.withReference),
      dropsAtLeastPercent: dropBand(slices),
    },
  };
};

const SLICE_FIELDS = ["read", "dropped", "orphaned", "exported"] as const;

export const sliceMismatches = (rows: readonly ExportRow[], slices: Slices) => {
  const threads = new Set(rows.map(threadKey)).size;
  const replies = rows.filter((row) => row.thread_ts !== null).length;
  const { complete, partial, lost, read } = slices.threads;
  const checks: [string, boolean][] = [
    ["roots.exported", slices.roots.exported === threads],
    ["roots.orphaned", slices.roots.orphaned === 0],
    ["replies.exported", slices.replies.exported === replies],
    ["threads.read", read === complete + partial + lost],
    ["threads.complete + partial", complete + partial === threads],
    ...(["roots", "replies", ...CHANNEL_KINDS] as const).map(
      (slice): [string, boolean] => {
        const { dropped, exported, orphaned } = slices[slice];
        return [
          `${slice}.read`,
          slices[slice].read === dropped + orphaned + exported,
        ];
      }
    ),
    ...SLICE_FIELDS.map((field): [string, boolean] => [
      `channel kinds ${field}`,
      CHANNEL_KINDS.reduce((total, kind) => total + slices[kind][field], 0) ===
        slices.roots[field] + slices.replies[field],
    ]),
  ];
  return checks.flatMap(([name, holds]) => (holds ? [] : [name]));
};

const statsFile = (
  rows: readonly ExportRow[],
  slices: Slices
): { readonly refused: string } | { readonly json: string } => {
  if (rows.length < MIN_MESSAGES) {
    return {
      refused: `the export has fewer than ${MIN_MESSAGES} messages; no stats are written for a corpus this small`,
    };
  }
  if (slices.roots.read + slices.replies.read > MAX_COUNT) {
    return {
      refused: `the export read more than ${MAX_COUNT} messages; no stats are written for a corpus this large`,
    };
  }
  const mismatched = sliceMismatches(rows, slices);
  if (mismatched.length > 0) {
    return {
      refused: `the slices in summary.json disagree with messages.jsonl (${mismatched.join(", ")})`,
    };
  }
  const { safe, stats } = statsOf(rows, slices);
  if (!safe) {
    return { refused: UNSAFE };
  }
  const json = Schema.encodeSync(Stats)(Schema.decodeUnknownSync(Stats)(stats));
  return { json: `${JSON.stringify(json, null, 2)}\n` };
};

const Summary = Schema.parseJson(
  Schema.Struct({ sha256: Schema.String, slices: Slices })
);

const validRow = (row: ExportRow) =>
  isSlackTs(row.ts) && (row.thread_ts === null || isSlackTs(row.thread_ts));

export const statsOfFiles = (messages: string, summary: string) => {
  const { sha256, slices } = Schema.decodeUnknownSync(Summary)(summary);
  if (sha256 !== contentHash(messages)) {
    return {
      refused: "summary.json does not belong to this messages.jsonl",
    } as const;
  }
  const lines = messages.split("\n").filter((line) => line !== "");
  const decoded = lines
    .flatMap((line) => Option.toArray(decodeLine(line)))
    .filter(validRow);
  if (decoded.length !== lines.length) {
    return {
      refused: `${lines.length - decoded.length} lines of messages.jsonl do not decode to a message`,
    } as const;
  }
  const rows = withoutOrphans(decoded);
  if (rows.length !== decoded.length) {
    return {
      refused: `${decoded.length - rows.length} replies in messages.jsonl have no root`,
    } as const;
  }
  return statsFile(rows, slices);
};

const required = (dir: string, name: string) => {
  const content = readPrivate(dir, name);
  if (content === undefined) {
    throw new Error(`${dir}/${name} is missing; run the export first`);
  }
  return content;
};

const DIFFERENCING_WARNING =
  "Two stats files from overlapping exports can be compared to recover small differences that neither file shows. Never let a second stats file leave this machine for this corpus.";

export const writeStats = (dir: string, replace = false) => {
  const earlier = [STATS, RELEASED].filter((name) => existsPrivate(dir, name));
  if (earlier.length > 0 && !replace) {
    return {
      refused: `${earlier.join(" and ")} already exists in ${dir}; pass --replace only if no earlier stats file has left this machine`,
    } as const;
  }
  const result = statsOfFiles(required(dir, MESSAGES), required(dir, SUMMARY));
  if ("refused" in result) {
    return result;
  }
  return {
    json: result.json,
    path: writePrivate(dir, STATS, result.json, { replace }),
  } as const;
};

export const markReleased = (dir: string) =>
  writePrivate(dir, RELEASED, `${contentHash(required(dir, STATS))}\n`, {
    replace: false,
  });

const FLAGS = ["--replace", "--mark-released"];

if (import.meta.main) {
  const flags = process.argv.slice(2);
  const unknown = flags.filter((flag) => !FLAGS.includes(flag));
  if (unknown.length > 0) {
    console.error(`unknown arguments: ${unknown.join(" ")}`);
    process.exit(2);
  }
  if (flags.includes("--mark-released")) {
    console.log(`wrote ${markReleased(OUT)}`);
    process.exit(0);
  }
  const replace = flags.includes("--replace");
  if (replace) {
    console.error(DIFFERENCING_WARNING);
  }
  const result = writeStats(OUT, replace);
  if ("refused" in result) {
    console.error(`stats refused: ${result.refused}`);
    process.exit(1);
  }
  console.log(result.json);
  console.log(`wrote ${result.path}`);
}
