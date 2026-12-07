import { queriesSoFar } from "@avazal/db-client/database-activity";
import { FileNode } from "@avazal/schema/documents/documents";
import { percentile } from "@avazal/testing/percentile";
import { Effect, Layer, Random, Schema } from "effect";
import { makeServedFetch } from "../../src/app";
import { PerfTracerLive } from "../../src/dev/perf-tracer";
import { AdmissionLive } from "../../src/http/admission";
import { MemoryGateLive } from "../../src/http/memory-gate";
import { apiWithoutWorker } from "../../tests/api-client";
import {
  API_ORIGIN,
  signUpWithSession,
} from "../../tests/worker/worker-harness";
import { monitor, setting } from "./chat-load-fixture";

const SCALE = {
  documents: setting("DOCUMENTS", 72),
  spike: setting("SPIKE", 60),
  perMinute: setting("PER_MINUTE", 90),
  seconds: setting("SECONDS", 60),
  seed: setting("SEED", 20_261_202),
};
const SHAPES = (process.env.SHAPES ?? "spike,warm,visit,steady").split(",");
const RUNNING = 12;

const BenchHarness = Layer.mergeAll(AdmissionLive, MemoryGateLive).pipe(
  Layer.provideMerge(apiWithoutWorker())
);

const markdownOf = (next: () => number, index: number) =>
  Array.from(
    { length: 20 + Math.floor(next() * 400) },
    (_, line) =>
      `${line % 12 === 0 ? "## " : "- "}Section ${index}.${line} ${"lorem ipsum dolor sit amet ".repeat(1 + Math.floor(next() * 3))}`
  ).join("\n");

const bench = Effect.gen(function* () {
  const seeded = Random.make(SCALE.seed);
  const next = () => Effect.runSync(seeded.next);
  const session = yield* signUpWithSession("document-burst");
  const { fetch } = yield* makeServedFetch;
  const cookie = session.jar.header();
  let inFlight = 0;
  let peakInFlight = 0;
  const call = async (path: string, init: RequestInit = {}) => {
    inFlight += 1;
    peakInFlight = Math.max(peakInFlight, inFlight);
    const began = performance.now();
    const response = await fetch(
      new Request(`${API_ORIGIN}${path}`, {
        ...init,
        headers: { cookie, "content-type": "application/json" },
      })
    );
    const text = await response.text();
    inFlight -= 1;
    return { status: response.status, text, ms: performance.now() - began };
  };
  const ids: string[] = [];
  let bytes = 0;
  for (let index = 0; index < SCALE.documents; index += 1) {
    const markdown = markdownOf(next, index);
    bytes += markdown.length;
    const created = yield* Effect.promise(() =>
      call("/v1/documents", {
        method: "POST",
        body: JSON.stringify({
          parentId: null,
          kind: "file",
          name: `Plan ${index}.md`,
          markdown,
        }),
      })
    );
    const node = Schema.decodeUnknownSync(FileNode)(JSON.parse(created.text));
    ids.push(node.id);
  }
  console.log(
    JSON.stringify({
      scale: SCALE,
      meanKb: Math.round(bytes / SCALE.documents / 1024),
    })
  );
  const read = (index: number) =>
    call(`/v1/documents/${ids[index % ids.length]}`);
  const parallel = (count: number, offset = 0) =>
    Promise.all(
      Array.from({ length: count }, (_, index) => read(index + offset))
    );
  const shapes: Record<
    string,
    () => Promise<Awaited<ReturnType<typeof call>>[]>
  > = {
    spike: () => parallel(SCALE.spike),
    warm: async () => [
      await call("/v1/documents"),
      ...(await parallel(SCALE.documents)),
    ],
    visit: async () => [await call("/v1/documents"), await read(0)],
    steady: async () => {
      const gapMs = 60_000 / SCALE.perMinute;
      const total = Math.round((SCALE.seconds * SCALE.perMinute) / 60);
      const spikeAt = Math.floor(total / 2);
      const results = await Promise.all(
        Array.from({ length: total }, async (_, index) => {
          await Bun.sleep(index * gapMs);
          return index === spikeAt
            ? parallel(SCALE.spike, index)
            : [await read(index)];
        })
      );
      return results.flat();
    },
  };
  for (const shape of SHAPES) {
    const run = shapes[shape];
    if (run === undefined) {
      return yield* Effect.dieMessage(`unknown shape ${shape}`);
    }
    Bun.gc(true);
    peakInFlight = 0;
    const queriesBefore = yield* queriesSoFar;
    const stop = monitor(fetch);
    const results = yield* Effect.promise(run);
    const measured = yield* Effect.promise(stop);
    const queries = (yield* queriesSoFar) - queriesBefore;
    const statuses = Object.groupBy(results, ({ status }) => String(status));
    const latencies = results.map(({ ms }) => ms);
    console.log(
      JSON.stringify({
        shape,
        requests: results.length,
        statuses: Object.fromEntries(
          Object.entries(statuses).map(([status, of]) => [status, of?.length])
        ),
        p50Ms: Math.round(percentile(latencies, 0.5)),
        p95Ms: Math.round(percentile(latencies, 0.95)),
        maxMs: Math.round(percentile(latencies, 1)),
        peakQueued: Math.max(0, peakInFlight - RUNNING),
        queriesPerRequest:
          Math.round((queries / Math.max(1, results.length)) * 10) / 10,
        ...measured,
      })
    );
  }
}).pipe(
  Effect.provide(BenchHarness),
  Effect.provide(PerfTracerLive),
  Effect.scoped
);

await Effect.runPromise(bench);
process.exit(0);
