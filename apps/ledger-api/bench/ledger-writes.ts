import { percentile } from "@avazal/testing/percentile";
import { Effect } from "effect";
import type { BenchContext } from "./bench-context";
import type { Transport } from "./ledger-transport";
import type { Measured, Statements } from "./measure";
import { probeQueries } from "./query-probe";
import { cycle, MAPPING, SECRET, type Step, session } from "./write-steps";

const sendStep = (send: Transport, step: Step) =>
  Effect.flatMap(send(step.path, step.body, step.options), (sent) =>
    sent.status === 200 || sent.status === 202
      ? Effect.succeed(sent.ms)
      : Effect.dieMessage(
          `${step.name} responded ${sent.status}: ${sent.text.slice(0, 300)}`
        )
  );

const summary = (
  name: string,
  timings: readonly number[],
  queries: number,
  dbMs: number
) =>
  ({
    name,
    p50: percentile(timings, 0.5),
    p95: percentile(timings, 0.95),
    p99: percentile(timings, 0.99),
    max: percentile(timings, 1),
    queries,
    dbMs,
    statements: [],
    statementMs: [],
    bytes: 0,
    sample: "",
    tokens: 0,
    targetMs: null,
    tokenBudget: null,
    latencyOk: null,
    tokensOk: null,
  }) satisfies Measured;

export const measureWrites = (
  send: Transport,
  context: BenchContext,
  asks: readonly string[],
  runs: number,
  onStatements?: Statements
) =>
  Effect.gen(function* () {
    const created = yield* send(
      "/v1/sources.create",
      {
        name: "Bench deploys",
        kind: "webhook",
        mapping: MAPPING,
        secret: SECRET,
      },
      session
    );
    const webhookId = JSON.parse(created.text).id as string;
    const timings = new Map<string, number[]>();
    const counts = new Map<string, { dbMs: number; queries: number }>();
    for (let turn = 0; turn < runs; turn += 1) {
      for (const step of cycle(context, asks, webhookId, turn)) {
        const probe =
          turn === 0
            ? yield* Effect.promise(() =>
                probeQueries(() => Effect.runPromise(sendStep(send, step)))
              )
            : undefined;
        const ms = probe ? probe.value : yield* sendStep(send, step);
        timings.set(step.name, [...(timings.get(step.name) ?? []), ms]);
        if (probe) {
          onStatements?.(step.name, probe.queries);
          counts.set(step.name, {
            queries: probe.queries.length,
            dbMs: probe.queries.reduce((total, query) => total + query.ms, 0),
          });
        }
      }
    }
    return [...timings].map(([name, samples]) =>
      summary(
        name,
        samples,
        counts.get(name)?.queries ?? 0,
        counts.get(name)?.dbMs ?? 0
      )
    );
  });
