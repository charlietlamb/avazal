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
export const MIN_CELL = 5;
const BASE = 5;
export const MIN_MESSAGES = 1000;
export const MAX_COUNT = 10_000_000;
const SCHEMA_VERSION = 3;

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
  ["21-100", 100],
  ["101-500", 500],
  ["501+", Number.POSITIVE_INFINITY],
] as const;
export const CARRYING = {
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

const Count = Schema.Int.pipe(
  Schema.greaterThanOrEqualTo(MIN_CELL),
  Schema.lessThanOrEqualTo(MAX_COUNT),
  Schema.multipleOf(BASE)
);
const counts = <const K extends string>(keys: readonly K[]) =>
  Schema.Struct(
    Object.fromEntries(keys.map((key) => [key, Count])) as {
      readonly [P in K]: typeof Count;
    }
  );
const labels = <K extends string>(buckets: readonly (readonly [K, number])[]) =>
  buckets.map(([label]) => label);

export const Stats = Schema.Struct({
  schemaVersion: Schema.Literal(SCHEMA_VERSION),
  messages: Count,
  channelKinds: Schema.NullOr(counts(["public", "nonPublic"])),
  threads: Schema.NullOr(
    Schema.Struct({
      threads: Count,
      replies: Count,
      repliesPerThread: counts(labels(REPLIES_PER_THREAD)),
    })
  ),
  replyLatency: Schema.NullOr(counts(labels(REPLY_LATENCY))),
  lengthChars: Schema.NullOr(counts(labels(LENGTH))),
  carrying: Schema.Struct(
    Object.fromEntries(
      CARRYING_KEYS.map((key) => [key, Schema.NullOr(Count)])
    ) as { readonly [P in Carrying]: Schema.NullOr<typeof Count> }
  ),
  drops: Schema.NullOr(
    Schema.Struct({
      roots: counts(["read", "dropped"]),
      replies: counts(["read", "dropped", "orphaned"]),
    })
  ),
});
export type Stats = typeof Stats.Type;

interface Block {
  readonly [key: string]: number | Block;
}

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

const valuesOf = (block: Block): number[] =>
  Object.values(block).flatMap((value) =>
    typeof value === "number" ? [value] : valuesOf(value)
  );

const rounded = <B extends Block>(block: B): B =>
  Object.fromEntries(
    Object.entries(block).map(([key, value]) => [
      key,
      typeof value === "number"
        ? Math.round(value / BASE) * BASE
        : rounded(value),
    ])
  ) as B;

const whole = <B extends Block>(block: B) =>
  valuesOf(block).every((value) => value >= MIN_CELL) ? rounded(block) : null;

export const rawCounts = (rows: readonly ExportRow[], slices: Slices) => {
  const threads = Map.groupBy(rows, threadKey);
  const replies = rows.filter((row) => row.thread_ts !== null);
  return {
    messages: rows.length,
    channelKinds: {
      public: slices.public.exported,
      nonPublic: slices.private.exported + slices.shared.exported,
    },
    threads: {
      threads: threads.size,
      replies: replies.length,
      repliesPerThread: histogram(
        REPLIES_PER_THREAD,
        [...threads.values()].map((thread) => thread.length - 1)
      ),
    },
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
    carrying: Object.fromEntries(
      CARRYING_KEYS.map((key) => [
        key,
        rows.filter(({ text }) => CARRYING[key].test(text)).length,
      ])
    ) as Record<Carrying, number>,
    drops: {
      roots: { read: slices.roots.read, dropped: slices.roots.dropped },
      replies: {
        read: slices.replies.read,
        dropped: slices.replies.dropped,
        orphaned: slices.replies.orphaned,
      },
    },
  };
};

export const statsOf = (rows: readonly ExportRow[], slices: Slices): Stats => {
  const raw = rawCounts(rows, slices);
  const threads = whole(raw.threads);
  return Schema.decodeUnknownSync(Stats)({
    schemaVersion: SCHEMA_VERSION,
    messages: rounded({ messages: raw.messages }).messages,
    channelKinds: whole(raw.channelKinds),
    threads,
    replyLatency: threads && whole(raw.replyLatency),
    lengthChars: whole(raw.lengthChars),
    carrying: Object.fromEntries(
      CARRYING_KEYS.map((key) => [
        key,
        whole({
          carrying: raw.carrying[key],
          notCarrying: raw.messages - raw.carrying[key],
        })?.carrying ?? null,
      ])
    ),
    drops: threads && whole(raw.drops),
  });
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
  return {
    json: `${JSON.stringify(Schema.encodeSync(Stats)(statsOf(rows, slices)), null, 2)}\n`,
  };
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
  "Two stats files from overlapping exports can be compared to pin counts that each file leaves out. Never let a second stats file leave this machine for this corpus.";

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
