import { percentile } from "@avazal/testing/percentile";
import { Effect } from "effect";
import type { BenchContext } from "./bench-context";
import type { Sent, Transport } from "./ledger-transport";
import type { Measured, Runs, Statements } from "./measure";
import { probeQueries } from "./query-probe";
import { createWebhook, cycle, type Step } from "./write-steps";

const sendStep = (send: Transport, step: Step) =>
  Effect.flatMap(send(step.path, step.body, step.options), (sent) =>
    sent.status === (step.status ?? 200)
      ? Effect.succeed(sent)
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

export const measureWriteCycle = <E, R>(
  send: Transport,
  run: (
    send: (step: Step) => Effect.Effect<Sent>,
    turn: number
  ) => Effect.Effect<void, E, R>,
  { runs, warmup }: Runs,
  onStatements?: Statements
) =>
  Effect.gen(function* () {
    const timings = new Map<string, number[]>();
    const counts = new Map<string, { dbMs: number; queries: number }>();
    const probeTurn = warmup > 0 ? -1 : 0;
    for (let turn = -warmup; turn < runs; turn += 1) {
      yield* run(
        (step) =>
          Effect.gen(function* () {
            const probe =
              turn === probeTurn
                ? yield* Effect.promise(() =>
                    probeQueries(() => Effect.runPromise(sendStep(send, step)))
                  )
                : undefined;
            const sent = probe?.value ?? (yield* sendStep(send, step));
            if (turn >= 0) {
              const samples = timings.get(step.name) ?? [];
              samples.push(sent.ms);
              timings.set(step.name, samples);
            }
            if (probe) {
              onStatements?.(step.name, probe.queries);
              counts.set(step.name, {
                queries: probe.queries.length,
                dbMs: probe.queries.reduce(
                  (total, query) => total + query.ms,
                  0
                ),
              });
            }
            return sent;
          }),
        turn + warmup
      );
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

export const measureWrites = (
  send: Transport,
  context: BenchContext,
  runs: number,
  onStatements?: Statements
) =>
  Effect.gen(function* () {
    const { text } = yield* send("/v1/inbox.list", {
      group: "needsYou",
      limit: 100,
    });
    const asks = (JSON.parse(text).items as { ask: string }[]).map(
      ({ ask }) => ask
    );
    const created = yield* sendStep(send, createWebhook);
    const webhookId = JSON.parse(created.text).id as string;
    return yield* measureWriteCycle(
      send,
      (step, turn) =>
        Effect.forEach(cycle(context, asks, webhookId, turn), step, {
          discard: true,
        }),
      { runs, warmup: 0 },
      onStatements
    );
  }).pipe(
    Effect.catchAllDefect((defect) =>
      Effect.sync(() => {
        console.log(`writes FAILED ${String(defect).slice(0, 400)}`);
        return [];
      })
    )
  );
