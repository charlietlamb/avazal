import { tokensOf } from "@avazal/ledger/api/budget";
import { percentile } from "@avazal/testing/percentile";
import { Effect } from "effect";
import type { LedgerRead } from "./ledger-reads";
import type { Transport } from "./ledger-transport";

export interface Runs {
  readonly runs: number;
  readonly warmup: number;
}

export interface Measured {
  readonly bytes: number;
  readonly latencyOk: boolean | null;
  readonly max: number;
  readonly name: string;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly sample: string;
  readonly targetMs: number | null;
  readonly tokenBudget: number | null;
  readonly tokens: number;
  readonly tokensOk: boolean | null;
}

const SAMPLE_CHARS = 600;

const within = (value: number, limit: number | undefined) =>
  limit === undefined ? null : value <= limit;

export const measure = (send: Transport, read: LedgerRead, runs: Runs) =>
  Effect.gen(function* () {
    const once = Effect.flatMap(
      send(read.path, read.body, read.headers),
      (sent) => {
        const payload =
          sent.status === 200 ? read.payloadOf(sent.text) : undefined;
        return payload === undefined
          ? Effect.dieMessage(
              `${read.name} responded ${sent.status}: ${sent.text.slice(0, 300)}`
            )
          : Effect.succeed({ ms: sent.ms, payload });
      }
    );
    yield* Effect.repeatN(once, Math.max(0, runs.warmup - 1));
    const samples = yield* Effect.replicateEffect(once, runs.runs);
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
  runs: Runs
) => Effect.forEach(reads, (read) => measure(send, read, runs));
