import { tokensOf } from "@avazal/ledger/api/budget";
import { percentile } from "@avazal/testing/percentile";
import { Array as Arr, Effect, Option } from "effect";
import type { Transport } from "./ledger-transport";
import { type Probed, probeQueries } from "./query-probe";
import type { LedgerRead } from "./read-builders";

export interface Runs {
  readonly runs: number;
  readonly warmup: number;
}

export interface Measured {
  readonly bytes: number;
  readonly dbMs: number | null;
  readonly latencyOk: boolean | null;
  readonly max: number;
  readonly name: string;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly queries: number | null;
  readonly sample: string;
  readonly statementMs: readonly number[];
  readonly statements: readonly string[];
  readonly targetMs: number | null;
  readonly tokenBudget: number | null;
  readonly tokens: number;
  readonly tokensOk: boolean | null;
}

export type Statements = (name: string, queries: readonly Probed[]) => void;

const SAMPLE_CHARS = 600;
const HEAD_CHARS = 160;
const WHITESPACE = /\s+/g;

const within = (value: number, limit: number | undefined) =>
  limit === undefined ? null : value <= limit;

const once = (send: Transport, read: LedgerRead) =>
  Effect.flatMap(send(read.path, read.body, read.options), (sent) => {
    const payload = sent.status === 200 ? read.payloadOf(sent.text) : undefined;
    return payload === undefined
      ? Effect.dieMessage(
          `${read.name} responded ${sent.status}: ${sent.text.slice(0, 300)}`
        )
      : Effect.succeed({ ms: sent.ms, payload });
  });

const PROBES = 5;

const probed = (send: Transport, read: LedgerRead) =>
  Effect.forEach(Array.from({ length: PROBES }), () =>
    Effect.promise(() =>
      probeQueries(() => Effect.runPromise(once(send, read)))
    )
  ).pipe(
    Effect.map((probes) =>
      probes
        .map(({ queries }) => queries)
        .reduce((fewest, queries) =>
          queries.length < fewest.length ? queries : fewest
        )
    )
  );

export const measure = (
  send: Transport,
  read: LedgerRead,
  runs: Runs,
  onStatements?: Statements
) =>
  Effect.gen(function* () {
    yield* Effect.repeatN(once(send, read), Math.max(0, runs.warmup - 1));
    const samples = yield* Effect.replicateEffect(once(send, read), runs.runs);
    const queries = onStatements ? yield* probed(send, read) : undefined;
    if (queries) {
      onStatements?.(read.name, queries);
    }
    const timings = samples.map(({ ms }) => ms);
    const largest = samples.reduce((max, sample) =>
      sample.payload.length > max.payload.length ? sample : max
    );
    const tokens = tokensOf(JSON.parse(largest.payload));
    const p95 = percentile(timings, 0.95);
    return {
      name: read.name,
      p50: percentile(timings, 0.5),
      p95,
      p99: percentile(timings, 0.99),
      max: percentile(timings, 1),
      queries: queries?.length ?? null,
      dbMs: queries?.reduce((total, query) => total + query.ms, 0) ?? null,
      statementMs:
        queries?.map((query) => Math.round(query.ms * 10) / 10) ?? [],
      statements:
        queries?.map((query) =>
          query.text.replace(WHITESPACE, " ").slice(0, HEAD_CHARS)
        ) ?? [],
      bytes: Buffer.byteLength(largest.payload),
      sample: largest.payload.slice(0, SAMPLE_CHARS),
      tokens,
      targetMs: read.targetMs ?? null,
      tokenBudget: read.tokenBudget ?? null,
      latencyOk: within(p95, read.targetMs),
      tokensOk: within(tokens, read.tokenBudget),
    } satisfies Measured;
  });

export const measureAll = (
  send: Transport,
  reads: readonly LedgerRead[],
  runs: Runs,
  onStatements?: Statements
) =>
  Effect.forEach(reads, (read) =>
    measure(send, read, runs, onStatements).pipe(
      Effect.tap((done) =>
        Effect.sync(() =>
          console.log(
            `${done.name.padEnd(36)} p50 ${done.p50.toFixed(1)} p95 ${done.p95.toFixed(1)} sql ${done.queries ?? "-"}`
          )
        )
      ),
      Effect.asSome,
      Effect.catchAllDefect((defect) =>
        Effect.sync(() => {
          console.log(`${read.name.padEnd(36)} FAILED ${String(defect)}`);
          return Option.none<Measured>();
        })
      )
    )
  ).pipe(Effect.map(Arr.getSomes));
