import { parseArgs } from "node:util";
import { MemoryKeyProviderLive } from "@avazal/crypto/keys/memory-key-provider";
import { MAX_WATCH_MS, WatchResult } from "@avazal/ledger/schema/events-watch";
import { percentile } from "@avazal/testing/percentile";
import { Effect, Fiber, Layer, Option, Schema } from "effect";
import { workspaceSession } from "../tests/support/harness";
import { SITE } from "../tests/support/harness-config";
import { addSource, appendEvents } from "../tests/support/ledger-calls";
import { benchHarness } from "./bench-harness";
import { makeTransport } from "./ledger-transport";
import { serveLedger } from "./serve";
import { serveWatchWeb } from "./watch-web";

const { values } = parseArgs({
  options: {
    entry: { type: "string", default: "apps/web/.output/server/index.mjs" },
    runs: { type: "string", default: "20" },
    idle: { type: "string", default: "3" },
    "idle-ms": { type: "string", default: String(MAX_WATCH_MS) },
  },
});
const wakeRuns = Number(values.runs);
const idleRuns = Number(values.idle);
const idleMs = Number(values["idle-ms"]);
const PARK_MS = 250;
const WAKE_TIMEOUT_MS = 5000;
const WARMUP = 3;
if (
  ![wakeRuns, idleRuns, idleMs].every(
    (n) => Number.isSafeInteger(n) && n > 0
  ) ||
  idleMs > MAX_WATCH_MS
) {
  throw new Error(
    "Use positive sample counts and an idle duration of at most 25 seconds"
  );
}

const decode = Schema.decodeUnknown(Schema.parseJson(WatchResult));
const summarize = (samples: readonly number[]) => ({
  p50: percentile(samples, 0.5),
  p95: percentile(samples, 0.95),
  max: percentile(samples, 1),
  samples,
});

const bench = Effect.gen(function* () {
  const session = yield* workspaceSession("watch@ledger.test");
  yield* addSource(session.orgId);
  const web = yield* serveWatchWeb(values.entry, yield* serveLedger);
  const send = makeTransport(web, { key: "", cookie: session.tokenCookie });
  const watch = (afterSeq: number, waitMs: number) =>
    Effect.gen(function* () {
      const { text, status, ms } = yield* send(
        "/api/ledger/v1/events.watch",
        { afterSeq, waitMs },
        { session: true, headers: { origin: SITE } }
      );
      if (status !== 200) {
        return yield* Effect.dieMessage(`events.watch responded ${status}`);
      }
      const { seq } = yield* decode(text);
      return { seq, ms, arrived: performance.now() };
    }).pipe(Effect.timeout(`${waitMs + 6000} millis`));

  let { seq } = yield* watch(0, 0);
  const wakes: number[] = [];
  const watchMs: number[] = [];
  for (let i = 0; i < WARMUP + wakeRuns; i++) {
    const parked = yield* Effect.forkScoped(watch(seq, WAKE_TIMEOUT_MS));
    yield* Effect.sleep(`${PARK_MS} millis`);
    if (Option.isSome(yield* Fiber.poll(parked))) {
      return yield* Effect.dieMessage("Watch completed before append");
    }
    const id = yield* appendEvents(session, [
      {
        type: "note.added",
        subject: `note:watch-${i}`,
        title: "Synthetic wake probe",
      },
    ]);
    const acknowledged = performance.now();
    const next = yield* Fiber.join(parked);
    const observed = yield* watch(0, 0);
    const wakeMs = next.arrived - acknowledged;
    if (
      id === "" ||
      next.seq <= seq ||
      next.seq !== observed.seq ||
      next.ms >= WAKE_TIMEOUT_MS
    ) {
      return yield* Effect.dieMessage(
        "Watch did not return the appended watermark via its delayed wake path"
      );
    }
    seq = next.seq;
    if (i >= WARMUP) {
      wakes.push(wakeMs);
      watchMs.push(next.ms);
    }
  }
  const idle = yield* Effect.replicateEffect(
    Effect.gen(function* () {
      const result = yield* watch(seq, idleMs);
      if (result.seq !== seq || result.ms < idleMs) {
        return yield* Effect.dieMessage(
          "Idle watch did not hold its watermark to timeout"
        );
      }
      return result.ms;
    }),
    idleRuns
  );
  console.log(
    JSON.stringify(
      {
        wakeRuns,
        idleRuns,
        idleMs,
        parkMs: PARK_MS,
        warmupWakeRuns: WARMUP,
        wakeFromAppendAck: summarize(wakes),
        wakeRequest: summarize(watchMs),
        idleRequest: summarize(idle),
      },
      null,
      2
    )
  );
});

await Effect.runPromise(
  bench.pipe(
    Effect.provide(benchHarness(MemoryKeyProviderLive, Layer.empty)),
    Effect.scoped
  )
);
