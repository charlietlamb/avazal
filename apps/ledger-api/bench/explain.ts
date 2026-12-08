import { Array as Arr, Effect } from "effect";
import type pg from "pg";
import type { Statements } from "./measure";
import type { Probed } from "./query-probe";

interface PlanSummary {
  readonly buffersHit: number;
  readonly buffersRead: number;
  readonly head: string;
  readonly indexes: readonly string[];
  readonly ms: number;
  readonly plan: string;
  readonly reads: readonly string[];
  readonly seqScans: readonly {
    readonly rows: number;
    readonly table: string;
  }[];
  readonly sql: string;
  readonly values: readonly unknown[];
}

const WHITESPACE = /\s+/g;
const EXPLAINABLE = /^\s*(select|with|insert|update|delete)\b/i;
const HEAD_CHARS = 110;
const SEQ_SCAN =
  /Seq Scan on (\S+)(?: \S+)?\s+\(cost=.*?\) \(actual time=\S+ rows=(\d+) loops=(\d+)\)/g;
const INDEX_SCAN = /Index (?:Only )?Scan (?:Backward )?using (\S+) on/g;
const BITMAP_SCAN = /Bitmap Index Scan on (\S+)/g;
const BUFFERS = /Buffers: shared (?:hit=(\d+))?(?: ?read=(\d+))?/;
const EXECUTION = /Execution Time: ([\d.]+) ms/;

const normalised = (text: string) => text.replace(WHITESPACE, " ").trim();

export const collector = () => {
  const statements = new Map<string, { probe: Probed; reads: Set<string> }>();
  const record: Statements = (name, queries) => {
    for (const probe of queries.filter(({ text }) => EXPLAINABLE.test(text))) {
      const key = normalised(probe.text);
      const known = statements.get(key);
      if (known) {
        known.reads.add(name);
      } else {
        statements.set(key, { probe, reads: new Set([name]) });
      }
    }
  };
  return { record, statements };
};

const matches = (plan: string, pattern: RegExp) => [...plan.matchAll(pattern)];

const summarise = (
  probe: Probed,
  text: string,
  reads: readonly string[],
  plan: string
): PlanSummary => {
  const buffers = BUFFERS.exec(plan);
  return {
    head: text.slice(0, HEAD_CHARS),
    reads,
    ms: Number(EXECUTION.exec(plan)?.[1] ?? 0),
    seqScans: matches(plan, SEQ_SCAN).map((found) => ({
      table: found[1] ?? "",
      rows: Number(found[2]) * Number(found[3]),
    })),
    indexes: [
      ...new Set(
        [...matches(plan, INDEX_SCAN), ...matches(plan, BITMAP_SCAN)].map(
          (found) => found[1] ?? ""
        )
      ),
    ],
    buffersHit: Number(buffers?.[1] ?? 0),
    buffersRead: Number(buffers?.[2] ?? 0),
    plan,
    sql: probe.text,
    values: probe.values,
  };
};

const explainOne = (
  client: pg.PoolClient,
  text: string,
  probe: Probed,
  reads: readonly string[]
) =>
  Effect.tryPromise(async () => {
    await client.query("begin");
    await client.query("set local jit = off");
    try {
      const { rows } = await client.query(
        `explain (analyze, buffers, timing off, format text) ${probe.text}`,
        [...probe.values]
      );
      return summarise(
        probe,
        text,
        reads,
        rows.map((row) => row["QUERY PLAN"]).join("\n")
      );
    } finally {
      await client.query("rollback");
    }
  }).pipe(Effect.option);

export const explainAll = (
  pool: pg.Pool,
  statements: ReturnType<typeof collector>["statements"]
) =>
  Effect.acquireUseRelease(
    Effect.promise(() => pool.connect()),
    (client) =>
      Effect.forEach([...statements], ([text, { probe, reads }]) =>
        explainOne(client, text, probe, [...reads])
      ).pipe(Effect.map(Arr.getSomes)),
    (client) => Effect.sync(() => client.release())
  );
