import { createHmac } from "node:crypto";
import { percentile } from "@avazal/testing/percentile";
import { Effect } from "effect";
import type { BenchContext } from "./bench-context";
import type { Options, Transport } from "./ledger-transport";
import type { Measured, Statements } from "./measure";
import { probeQueries } from "./query-probe";

const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const SNOOZE_MS = 2 * 86_400_000;
const SEEN_BATCH = 20;
const MAPPING = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "deploy:{$.id}",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha}",
  data: "$",
};

interface Step {
  readonly body: object;
  readonly name: string;
  readonly options: Options;
  readonly path: string;
}

const session: Options = { session: true };

const signed = (body: object, id: string): Options => {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac(
    "sha256",
    Buffer.from(SECRET.replace("whsec_", ""), "base64")
  )
    .update(`${id}.${timestamp}.${JSON.stringify(body)}`)
    .digest("base64");
  return {
    headers: {
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": `v1,${signature}`,
    },
  };
};

const rpc = (operation: string, body: object, label = operation): Step => ({
  name: label,
  path: `/v1/${operation}`,
  body,
  options: session,
});

const cycle = (
  context: BenchContext,
  asks: readonly string[],
  webhookId: string,
  turn: number
): readonly Step[] => {
  const ask = asks[turn % asks.length] ?? "";
  const until = new Date(Date.now() + SNOOZE_MS).toISOString();
  const pair = { from: context.eventId, to: context.workEventId, rel: "about" };
  const join = {
    actor: `slack:user:T1:U${turn + 1}`,
    personId: `per_bench_${turn + 1}`,
  };
  const delivery = { service: "api", items: [{ id: `d${turn}`, sha: "abc" }] };
  return [
    rpc("inbox.mark", { ask, mark: "done" }, "inbox.mark done"),
    rpc("inbox.unmark", { ask }),
    rpc("inbox.mark", { ask, mark: "snoozed", until }, "inbox.mark snoozed"),
    rpc("inbox.unmark", { ask }),
    rpc("inbox.seen", { asks: asks.slice(0, SEEN_BATCH) }),
    rpc(
      "links.decide",
      { ...pair, decision: "confirm" },
      "links.decide confirm"
    ),
    rpc("links.decide", { ...pair, decision: "undo" }, "links.decide undo"),
    rpc("people.unlink", join),
    rpc("people.link", join),
    {
      name: "webhook ingress",
      path: `/webhooks/in/${webhookId}`,
      body: delivery,
      options: signed(delivery, `msg_${turn}`),
    },
  ];
};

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
