import { Option, Schema } from "effect";
import { readPrivate, writePrivate } from "../../private-files";
import { CHANNEL_KINDS, Slices } from "./release";
import { decodeLine, type ExportRow, threadKey, withoutOrphans } from "./row";

const OUT = `${import.meta.dir}/.private`;
const MESSAGES = "messages.jsonl";
const SUMMARY = "summary.json";
const STATS = "stats.json";
const MIN_CELL = 5;
const RATE_DIGITS = 10_000;
const SCHEMA_VERSION = 1;

const THREAD_REPLIES = [
  ["0", 0],
  ["1", 1],
  ["2-4", 4],
  ["5-9", 9],
  ["10+", Number.POSITIVE_INFINITY],
] as const;
const REPLY_LATENCY = [
  ["under-1m", 59],
  ["1m-10m", 599],
  ["10m-1h", 3599],
  ["1h-6h", 21_599],
  ["6h-1d", 86_399],
  ["1d-7d", 604_799],
  ["over-7d", Number.POSITIVE_INFINITY],
] as const;
const LENGTH = [
  ["1-20", 20],
  ["21-50", 50],
  ["51-100", 100],
  ["101-200", 200],
  ["201-500", 500],
  ["501-1000", 1000],
  ["1001+", Number.POSITIVE_INFINITY],
] as const;
const CARRYING = {
  ticketKey: /(?<![\w/-])[A-Z][A-Z\d]{1,9}-\d{1,6}(?!\d)/u,
  linearUrl: /linear\.app\/ws-[0-9a-f]{8}\/issue\//u,
  githubPull: /github\.com\/org-[0-9a-f]{8}\/repo-[0-9a-f]{8}\/pull\/\d/u,
  githubIssue: /github\.com\/org-[0-9a-f]{8}\/repo-[0-9a-f]{8}\/issues\/\d/u,
  githubCommit:
    /github\.com\/org-[0-9a-f]{8}\/repo-[0-9a-f]{8}\/commit\/[0-9a-f]/u,
  issueNumber: /(?<![\w&/])#\d{1,6}(?!\d)/u,
  commitHash: /\bsha-[0-9a-f]{8}\b/u,
  otherUrl: /\[url\]/u,
  slackLink: /\[slack-link\]/u,
} as const;
type Carrying = keyof typeof CARRYING;
const CARRYING_KEYS = Object.keys(CARRYING) as Carrying[];

const Cell = Schema.NullOr(Schema.Number);
const cells = <const K extends string>(keys: readonly K[]) =>
  Schema.Struct(
    Object.fromEntries(keys.map((key) => [key, Cell])) as {
      readonly [P in K]: typeof Cell;
    }
  );
const labels = <K extends string>(buckets: readonly (readonly [K, number])[]) =>
  buckets.map(([label]) => label);

const SliceCells = cells(["read", "dropped", "orphaned", "exported"]);

export const Stats = Schema.Struct({
  schemaVersion: Schema.Literal(SCHEMA_VERSION),
  messages: Cell,
  threads: Cell,
  roots: Cell,
  replies: Cell,
  messagesByChannelKind: cells(CHANNEL_KINDS),
  threadReplies: cells(labels(THREAD_REPLIES)),
  replyLatency: cells(labels(REPLY_LATENCY)),
  lengthChars: cells(labels(LENGTH)),
  carryingRate: cells(CARRYING_KEYS),
  drops: Schema.Struct({
    roots: SliceCells,
    replies: SliceCells,
    public: SliceCells,
    private: SliceCells,
    shared: SliceCells,
    threads: cells(["read", "complete", "partial", "lost"]),
  }),
});
export type Stats = typeof Stats.Type;

const cell = (count: number) => (count < MIN_CELL ? null : count);

const rate = (count: number, total: number) =>
  count < MIN_CELL || total === 0
    ? null
    : Math.round((count / total) * RATE_DIGITS) / RATE_DIGITS;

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
        cell(values.filter((value) => value > from && value <= upTo).length),
      ];
    })
  ) as { readonly [P in K]: number | null };

const suppressed = <T extends Record<string, number>>(counts: T) =>
  Object.fromEntries(
    Object.entries(counts).map(([key, count]) => [key, cell(count)])
  ) as { readonly [P in keyof T]: number | null };

const secondsOf = (ts: string) => Math.floor(Number(ts));

export const statsOf = (rows: readonly ExportRow[], slices: Slices): Stats => {
  const threads = Map.groupBy(rows, threadKey);
  const replies = rows.filter((row) => row.thread_ts !== null);
  return Schema.decodeUnknownSync(Stats)({
    schemaVersion: SCHEMA_VERSION,
    messages: cell(rows.length),
    threads: cell(threads.size),
    roots: cell(rows.length - replies.length),
    replies: cell(replies.length),
    messagesByChannelKind: Object.fromEntries(
      CHANNEL_KINDS.map((kind) => [kind, cell(slices[kind].exported)])
    ),
    threadReplies: histogram(
      THREAD_REPLIES,
      [...threads.values()].map((thread) => thread.length - 1)
    ),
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
    carryingRate: Object.fromEntries(
      CARRYING_KEYS.map((key) => [
        key,
        rate(
          rows.filter(({ text }) => CARRYING[key].test(text)).length,
          rows.length
        ),
      ])
    ),
    drops: {
      roots: suppressed(slices.roots),
      replies: suppressed(slices.replies),
      public: suppressed(slices.public),
      private: suppressed(slices.private),
      shared: suppressed(slices.shared),
      threads: suppressed(slices.threads),
    },
  });
};

const Summary = Schema.parseJson(Schema.Struct({ slices: Slices }));

const required = (name: string) => {
  const content = readPrivate(OUT, name);
  if (content === undefined) {
    throw new Error(`${OUT}/${name} is missing; run the export first`);
  }
  return content;
};

if (import.meta.main) {
  const rows = withoutOrphans(
    required(MESSAGES)
      .split("\n")
      .flatMap((line) => Option.toArray(decodeLine(line)))
  );
  const { slices } = Schema.decodeUnknownSync(Summary)(required(SUMMARY));
  const json = `${JSON.stringify(Schema.encodeSync(Stats)(statsOf(rows, slices)), null, 2)}\n`;
  writePrivate(OUT, STATS, json);
  console.log(json);
  console.log(`wrote ${OUT}/${STATS}`);
}
