import { integerPoint, type Range, type Relation, type Term } from "./integer";
import { CHANNEL_KINDS, type Slices } from "./release";
import type { ExportRow } from "./row";
import { CARRYING } from "./stats";

const SMALL = 5;
const HALF_STEP = 2;
const CAP = 10_000_000;

const PER_THREAD = [
  ["0", 0, 0],
  ["1", 1, 1],
  ["2-4", 2, 4],
  ["5+", 5, CAP],
] as const;
const LATENCY = [
  ["under-10m", Number.NEGATIVE_INFINITY, 599],
  ["10m-1h", 600, 3599],
  ["1h-1d", 3600, 86_399],
  ["over-1d", 86_400, Number.POSITIVE_INFINITY],
] as const;
const LENGTH = [
  ["1-20", 0, 20],
  ["21-100", 21, 100],
  ["101-500", 101, 500],
  ["501+", 501, Number.POSITIVE_INFINITY],
] as const;
const LONG_PATTERNS = ["linearUrl", "githubPull", "githubIssue", "githubCommit"];
const SHORTEST_LONG = 20;

const equal = (left: readonly string[], right: readonly string[]): Relation => ({
  atMost: false,
  terms: [
    ...left.map((name): Term => [name, 1]),
    ...right.map((name): Term => [name, -1]),
  ],
});

const atMost = (left: readonly Term[], right: readonly Term[]): Relation => ({
  atMost: true,
  terms: [...left, ...right.map(([name, weight]): Term => [name, -weight])],
});

const each = (names: readonly string[]): Term[] =>
  names.map((name) => [name, 1]);

const inBins = (
  prefix: string,
  bins: readonly (readonly [string, number, number])[],
  values: readonly number[]
) =>
  bins.map(([label, low, high]): [string, number] => [
    `${prefix}.${label}`,
    values.filter((value) => value >= low && value <= high).length,
  ]);

const binNames = (
  prefix: string,
  bins: readonly (readonly [string, number, number])[]
) => bins.map(([label]) => `${prefix}.${label}`);

export const modelOf = (rows: readonly ExportRow[], slices: Slices) => {
  const replies = rows.filter((row) => row.thread_ts !== null);
  const sizes = new Map<string, number>();
  for (const row of rows) {
    const key = `${row.channel}/${row.thread_ts ?? row.ts}`;
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  const seconds = (ts: string) => Math.floor(Number.parseFloat(ts));
  const carrying = Object.entries(CARRYING).map(
    ([key, pattern]) =>
      [key, rows.filter(({ text }) => pattern.test(text)).length] as const
  );
  const truth = new Map<string, number>([
    ["messages", rows.length],
    ["channelKinds.public", slices.public.exported],
    [
      "channelKinds.nonPublic",
      slices.private.exported + slices.shared.exported,
    ],
    ["threads.threads", sizes.size],
    ["threads.replies", replies.length],
    ...inBins(
      "threads.repliesPerThread",
      PER_THREAD,
      [...sizes.values()].map((size) => size - 1)
    ),
    ...inBins(
      "replyLatency",
      LATENCY,
      replies.map(
        (reply) => seconds(reply.ts) - seconds(reply.thread_ts ?? reply.ts)
      )
    ),
    ...inBins(
      "lengthChars",
      LENGTH,
      rows.map(({ text }) => text.length)
    ),
    ...carrying.map(([key, count]): [string, number] => [
      `carrying.${key}`,
      count,
    ]),
    ...carrying.map(([key, count]): [string, number] => [
      `notCarrying.${key}`,
      rows.length - count,
    ]),
    ["drops.roots.read", slices.roots.read],
    ["drops.roots.dropped", slices.roots.dropped],
    ["drops.replies.read", slices.replies.read],
    ["drops.replies.dropped", slices.replies.dropped],
    ["drops.replies.orphaned", slices.replies.orphaned],
    ...CHANNEL_KINDS.flatMap((kind) =>
      (["read", "dropped", "orphaned", "exported"] as const).map(
        (field): [string, number] => [`${kind}.${field}`, slices[kind][field]]
      )
    ),
    ["outcome.complete", slices.threads.complete],
    ["outcome.partial", slices.threads.partial],
    ["outcome.lost", slices.threads.lost],
  ]);
  const perThread = binNames("threads.repliesPerThread", PER_THREAD);
  const relations: Relation[] = [
    equal(["messages"], ["threads.threads", "threads.replies"]),
    equal(["channelKinds.public"], ["public.exported"]),
    equal(["channelKinds.nonPublic"], ["private.exported", "shared.exported"]),
    equal(
      ["messages"],
      CHANNEL_KINDS.map((kind) => `${kind}.exported`)
    ),
    equal(["threads.threads"], perThread),
    atMost(
      PER_THREAD.map(([, low], at): Term => [perThread[at] ?? "", low]),
      [["threads.replies", 1]]
    ),
    atMost(
      [["threads.replies", 1]],
      PER_THREAD.map(([, , high], at): Term => [perThread[at] ?? "", high])
    ),
    equal(["threads.replies"], binNames("replyLatency", LATENCY)),
    equal(["messages"], binNames("lengthChars", LENGTH)),
    ...carrying.map(([key]) =>
      equal(["messages"], [`carrying.${key}`, `notCarrying.${key}`])
    ),
    ...LONG_PATTERNS.map((key) =>
      atMost(
        [[`carrying.${key}`, 1]],
        each(
          LENGTH.filter(([, low]) => low > SHORTEST_LONG).map(
            ([label]) => `lengthChars.${label}`
          )
        )
      )
    ),
    equal(["drops.roots.read"], ["drops.roots.dropped", "threads.threads"]),
    equal(
      ["drops.replies.read"],
      ["drops.replies.dropped", "drops.replies.orphaned", "threads.replies"]
    ),
    ...CHANNEL_KINDS.map((kind) =>
      equal(
        [`${kind}.read`],
        [`${kind}.dropped`, `${kind}.orphaned`, `${kind}.exported`]
      )
    ),
    ...(["read", "dropped", "orphaned"] as const).map((field) =>
      equal(
        CHANNEL_KINDS.map((kind) => `${kind}.${field}`),
        field === "orphaned"
          ? ["drops.replies.orphaned"]
          : [`drops.roots.${field}`, `drops.replies.${field}`]
      )
    ),
    equal(["threads.threads"], ["outcome.complete", "outcome.partial"]),
    atMost([["drops.roots.dropped", 1]], [["outcome.lost", 1]]),
    atMost([["outcome.partial", 1]], [["drops.replies.dropped", 1]]),
    atMost(
      each(["outcome.partial", "outcome.lost"]),
      each([
        "drops.roots.dropped",
        "drops.replies.dropped",
        "drops.replies.orphaned",
      ])
    ),
  ];
  return { truth, relations };
};

const holds = (
  point: ReadonlyMap<string, number>,
  relations: readonly Relation[]
) =>
  relations.every(({ atMost: bound, terms }) => {
    const value = terms.reduce(
      (total, [name, weight]) => total + weight * (point.get(name) ?? Number.NaN),
      0
    );
    return bound ? value <= 0 : value === 0;
  });

const shownIn = (file: unknown, prefix = ""): [string, number][] =>
  typeof file === "object" && file !== null
    ? Object.entries(file).flatMap(([key, value]) =>
        typeof value === "number"
          ? [[`${prefix}${key}`, value] as [string, number]]
          : shownIn(value, `${prefix}${key}.`)
      )
    : [];

export const attack = (
  file: string,
  rows: readonly ExportRow[],
  slices: Slices
) => {
  const { truth, relations } = modelOf(rows, slices);
  if (!holds(truth, relations)) {
    throw new Error("the attacker's model does not hold for this export");
  }
  const shown = shownIn(JSON.parse(file)).filter(
    ([name]) => name !== "schemaVersion"
  );
  const box = new Map<string, Range>(
    [...truth.keys()].map((name) => [name, [0, CAP]])
  );
  for (const [name, value] of shown) {
    if (!truth.has(name)) {
      throw new Error(`the attacker has no quantity for ${name}`);
    }
    box.set(name, [Math.max(SMALL, value - HALF_STEP), value + HALF_STEP]);
  }
  const outside = [...box].filter(([name, [low, high]]) => {
    const value = truth.get(name) ?? Number.NaN;
    return !(value >= low && value <= high);
  });
  if (outside.length > 0) {
    throw new Error(`the file contradicts the export at ${outside[0]?.[0]}`);
  }
  const small = [...truth].filter(([, value]) => value > 0 && value < SMALL);
  return {
    published: shown.map(([name]) => name),
    small: small.map(([name]) => name),
    provablyNonZero: small
      .filter(
        ([name]) =>
          integerPoint(relations, new Map(box).set(name, [0, 0])) === undefined
      )
      .map(([name]) => name),
  };
};
