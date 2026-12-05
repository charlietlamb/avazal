import { Option, Schema } from "effect";
import { readPrivate, writePrivate } from "../../private-files";
import {
  atMost,
  type Cells,
  derivable,
  equal,
  primaryCells,
  type Relation,
  type Rule,
  relationsHold,
  sum,
  suppress,
  type Truth,
} from "./disclosure";
import { CHANNEL_KINDS, Slices } from "./release";
import {
  contentHash,
  decodeLine,
  type ExportRow,
  threadKey,
  withoutOrphans,
} from "./row";

const OUT = `${import.meta.dir}/.private`;
const MESSAGES = "messages.jsonl";
const SUMMARY = "summary.json";
const STATS = "stats.json";
export const RULE: Rule = { base: 5, minCell: 5 };
export const MIN_MESSAGES = 1000;
const MAX_COUNT = 10_000_000;
const SCHEMA_VERSION = 2;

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
const ROOT_DROPS = ["read", "dropped"] as const;
const REPLY_DROPS = ["read", "dropped", "orphaned"] as const;
const THREAD_OUTCOMES = ["complete", "partial", "lost"] as const;

const Cell = Schema.NullOr(
  Schema.Int.pipe(
    Schema.greaterThanOrEqualTo(RULE.minCell),
    Schema.lessThanOrEqualTo(MAX_COUNT),
    Schema.multipleOf(RULE.base)
  )
);
const cells = <const K extends string>(keys: readonly K[]) =>
  Schema.Struct(
    Object.fromEntries(keys.map((key) => [key, Cell])) as {
      readonly [P in K]: typeof Cell;
    }
  );
const labels = <K extends string>(buckets: readonly (readonly [K, number])[]) =>
  buckets.map(([label]) => label);

const KindDrops = cells(REPLY_DROPS);

export const Stats = Schema.Struct({
  schemaVersion: Schema.Literal(SCHEMA_VERSION),
  messages: Cell,
  threads: Cell,
  replies: Cell,
  messagesByChannelKind: cells(CHANNEL_KINDS),
  threadReplies: cells(labels(THREAD_REPLIES)),
  replyLatency: cells(labels(REPLY_LATENCY)),
  lengthChars: cells(labels(LENGTH)),
  carrying: cells(CARRYING_KEYS),
  drops: Schema.Struct({
    roots: cells(ROOT_DROPS),
    replies: cells(REPLY_DROPS),
    public: KindDrops,
    private: KindDrops,
    shared: KindDrops,
    threads: cells(THREAD_OUTCOMES),
  }),
});
export type Stats = typeof Stats.Type;

const names = (prefix: string, keys: readonly string[]) =>
  keys.map((key) => `${prefix}.${key}`);
const across = (field: string) =>
  names("drops", CHANNEL_KINDS).map((kind) => `${kind}.${field}`);
const lowerEdges = <K extends string>(
  buckets: readonly (readonly [K, number])[]
) =>
  buckets.map(
    ([label], at) =>
      [label, at === 0 ? 0 : (buckets[at - 1]?.[1] ?? 0) + 1] as const
  );

export const RELATIONS: readonly Relation[] = [
  sum("messages", ["threads", "replies"]),
  sum("messages", names("messagesByChannelKind", CHANNEL_KINDS)),
  sum("messages", names("lengthChars", labels(LENGTH))),
  sum("threads", names("threadReplies", labels(THREAD_REPLIES))),
  sum("replies", names("replyLatency", labels(REPLY_LATENCY))),
  atMost(
    lowerEdges(THREAD_REPLIES).map(([label, low]) => [
      `threadReplies.${label}`,
      low,
    ]),
    "replies"
  ),
  ...CARRYING_KEYS.map((key) =>
    sum("messages", [`carrying.${key}`, `hidden.notCarrying.${key}`])
  ),
  sum("drops.roots.read", ["drops.roots.dropped", "threads"]),
  sum("drops.replies.read", [
    "drops.replies.dropped",
    "drops.replies.orphaned",
    "replies",
  ]),
  ...CHANNEL_KINDS.map((kind) =>
    sum(`drops.${kind}.read`, [
      `drops.${kind}.dropped`,
      `drops.${kind}.orphaned`,
      `messagesByChannelKind.${kind}`,
    ])
  ),
  equal(["drops.roots.read", "drops.replies.read"], across("read")),
  equal(["drops.roots.dropped", "drops.replies.dropped"], across("dropped")),
  sum("drops.replies.orphaned", across("orphaned")),
  sum("threads", ["drops.threads.complete", "drops.threads.partial"]),
  atMost([["drops.roots.dropped", 1]], "drops.threads.lost"),
  atMost([["drops.threads.partial", 1]], "drops.replies.dropped"),
];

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
  );

const pick = <K extends string>(
  record: Readonly<Record<K, number>>,
  keys: readonly K[]
) => Object.fromEntries(keys.map((key) => [key, record[key]]));

const secondsOf = (ts: string) => Math.floor(Number(ts));

const flatten = <V>(value: object, prefix = ""): [string, V][] =>
  Object.entries(value).flatMap(([key, inner]) =>
    typeof inner === "object" && inner !== null
      ? flatten<V>(inner, `${prefix}${key}.`)
      : [[`${prefix}${key}`, inner as V] as [string, V]]
  );

const nest = (flat: Cells) => {
  const root: Record<string, unknown> = {};
  for (const [path, value] of Object.entries(flat)) {
    const keys = path.split(".");
    const leaf = keys.pop() ?? path;
    let node = root;
    for (const key of keys) {
      node[key] ??= {};
      node = node[key] as Record<string, unknown>;
    }
    node[leaf] = value;
  }
  return root;
};

export const countsOf = (rows: readonly ExportRow[], slices: Slices) => {
  const threads = Map.groupBy(rows, threadKey);
  const replies = rows.filter((row) => row.thread_ts !== null);
  const carrying = Object.fromEntries(
    CARRYING_KEYS.map((key) => [
      key,
      rows.filter(({ text }) => CARRYING[key].test(text)).length,
    ])
  ) as Record<Carrying, number>;
  const published = flatten<number>({
    messages: rows.length,
    threads: threads.size,
    replies: replies.length,
    messagesByChannelKind: Object.fromEntries(
      CHANNEL_KINDS.map((kind) => [kind, slices[kind].exported])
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
    carrying,
    drops: {
      roots: pick(slices.roots, ROOT_DROPS),
      replies: pick(slices.replies, REPLY_DROPS),
      ...Object.fromEntries(
        CHANNEL_KINDS.map((kind) => [kind, pick(slices[kind], REPLY_DROPS)])
      ),
      threads: pick(slices.threads, THREAD_OUTCOMES),
    },
  });
  const hidden = flatten<number>(
    Object.fromEntries(
      CARRYING_KEYS.map((key) => [key, rows.length - carrying[key]])
    ),
    "hidden.notCarrying."
  );
  return {
    publishable: published.map(([name]) => name),
    truth: Object.fromEntries([...published, ...hidden]) as Truth,
  };
};

const toStats = (flat: Cells) =>
  Schema.decodeUnknownSync(Stats)({
    schemaVersion: SCHEMA_VERSION,
    ...nest(flat),
  });

export const statsOf = (
  rows: readonly ExportRow[],
  slices: Slices
): Stats | undefined => {
  const { publishable, truth } = countsOf(rows, slices);
  const start = {
    ...primaryCells(truth, publishable, RULE),
    ...Object.fromEntries(
      CARRYING_KEYS.filter(
        (key) => (truth[`hidden.notCarrying.${key}`] ?? 0) < RULE.minCell
      ).map((key) => [`carrying.${key}`, null])
    ),
  };
  const cells = suppress(truth, start, RELATIONS, RULE);
  return cells === undefined ? undefined : toStats(cells);
};

export const publishedCells = (
  stats: Stats,
  publishable: readonly string[]
): Cells => {
  const written = new Map(
    flatten<number | null>(Schema.encodeSync(Stats)(stats))
  );
  return Object.fromEntries(
    publishable.map((name) => [name, written.get(name) ?? null])
  );
};

export const disclosedBy = (
  stats: Stats,
  rows: readonly ExportRow[],
  slices: Slices
) => {
  const { publishable, truth } = countsOf(rows, slices);
  return derivable(truth, publishedCells(stats, publishable), RELATIONS, RULE);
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
  if (!relationsHold(countsOf(rows, slices).truth, RELATIONS)) {
    return {
      refused: "the slices in summary.json disagree with messages.jsonl",
    };
  }
  const stats = statsOf(rows, slices);
  if (stats === undefined) {
    return {
      refused:
        "no set of blanks protects every small count in this export, so nothing is written",
    };
  }
  const leaks = disclosedBy(stats, rows, slices);
  if (leaks.length > 0) {
    return {
      refused: `a suppressed cell could be derived from the published ones (${leaks.join(", ")})`,
    };
  }
  return {
    json: `${JSON.stringify(Schema.encodeSync(Stats)(stats), null, 2)}\n`,
  };
};

const Summary = Schema.parseJson(
  Schema.Struct({ sha256: Schema.String, slices: Slices })
);

export const statsOfFiles = (messages: string, summary: string) => {
  const { sha256, slices } = Schema.decodeUnknownSync(Summary)(summary);
  if (sha256 !== contentHash(messages)) {
    return {
      refused: "summary.json does not belong to this messages.jsonl",
    } as const;
  }
  return statsFile(
    withoutOrphans(
      messages.split("\n").flatMap((line) => Option.toArray(decodeLine(line)))
    ),
    slices
  );
};

const required = (name: string) => {
  const content = readPrivate(OUT, name);
  if (content === undefined) {
    throw new Error(`${OUT}/${name} is missing; run the export first`);
  }
  return content;
};

if (import.meta.main) {
  const result = statsOfFiles(required(MESSAGES), required(SUMMARY));
  if ("refused" in result) {
    console.error(`stats refused: ${result.refused}`);
    process.exit(1);
  }
  writePrivate(OUT, STATS, result.json);
  console.log(result.json);
  console.log(`wrote ${OUT}/${STATS}`);
}
