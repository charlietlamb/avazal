import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { memoryKeyProvider } from "@avazal/crypto/keys/memory-key-provider";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { percentile } from "@avazal/testing/percentile";
import { Clock, Effect, Redacted } from "effect";
import pg from "pg";
import { BENCH_QUERY } from "../tests/support/bench-org-events";
import { harnessWith } from "../tests/support/harness";
import { benchContext } from "./bench-context";
import { BENCH_MASTER, loadSnapshot, saveSnapshot } from "./bench-snapshot";
import { makeTransport, type Transport } from "./ledger-transport";
import { call, cursorsOf, measure } from "./log-measure";
import { serveLedger } from "./serve";

const { values } = parseArgs({
  options: {
    events: { type: "string", default: "30000" },
    runs: { type: "string", default: "60" },
    pages: { type: "string", default: "40" },
    first: { type: "string", default: "25" },
    next: { type: "string", default: "25" },
    format: { type: "string", default: "detailed" },
    out: { type: "string", default: ".e2e/ledger-bench-log.json" },
    snapshot: { type: "string", default: ".e2e/log-seed" },
    fixture: { type: "string" },
  },
});
const FIXTURE_PAGES = 160;
const FIXTURE_LIMIT = 25;
const first = { format: values.format, limit: Number(values.first) };
const next = { format: values.format, limit: Number(values.next) };

const write = (path: string, value: unknown) =>
  Effect.promise(async () => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
  });

const fixtureOf = (send: Transport, path: string) =>
  Effect.flatMap(
    Effect.all(
      ["detailed", "preview"].map((format) =>
        cursorsOf(send, { format, limit: FIXTURE_LIMIT }, FIXTURE_PAGES)
      )
    ),
    ([detailed, preview]) =>
      write(path, { detailed: detailed?.items, preview: preview?.items })
  );

const bench = Effect.gen(function* () {
  const began = yield* Clock.currentTimeMillis;
  const key = yield* existsSync(join(values.snapshot, "seed.json"))
    ? loadSnapshot(values.snapshot)
    : saveSnapshot(values.snapshot, Number(values.events));
  console.log(
    `org ready in ${((yield* Clock.currentTimeMillis) - began) / 1000}s`
  );
  const send = makeTransport(yield* serveLedger, key);
  const context = yield* benchContext(send, BENCH_QUERY);
  const { url } = yield* DatabaseConfig;
  const pool = yield* Effect.acquireRelease(
    Effect.sync(() => new pg.Pool({ connectionString: Redacted.value(url) })),
    (opened) => Effect.promise(() => opened.end())
  );
  const head = yield* call(send, first);
  const walk = yield* cursorsOf(
    send,
    { ...next, cursor: head.json.nextCursor },
    Number(values.pages)
  );
  const person = { person: [context.personId] };
  const personWalk = yield* cursorsOf(send, { ...next, ...person }, 10);
  const cases = [
    ["first page", first],
    ["page 2", { ...next, cursor: walk.cursors[0] }],
    [
      `page ${walk.cursors.length + 1}`,
      { ...next, cursor: walk.cursors.at(-1) },
    ],
    ["person first page", { ...first, ...person }],
    [
      "person page 10",
      { ...next, ...person, cursor: personWalk.cursors.at(-1) },
    ],
  ] as const;
  const results = yield* Effect.forEach(cases, ([name, body]) =>
    measure(send, pool, Number(values.runs), name, body)
  );
  const walkMs: number[] = [];
  for (const cursor of walk.cursors) {
    walkMs.push((yield* call(send, { ...next, cursor })).ms);
  }
  const report = {
    events: Number(values.events),
    first,
    next,
    walk: {
      pages: walk.cursors.length,
      rows: walk.items.length,
      p50: percentile(walkMs, 0.5),
      p95: percentile(walkMs, 0.95),
    },
    results,
  };
  yield* write(values.out, report);
  if (values.fixture) {
    yield* fixtureOf(send, values.fixture);
  }
  for (const result of results) {
    console.log(
      `${result.name.padEnd(20)} p50 ${result.p50.toFixed(1)} p95 ${result.p95.toFixed(1)} bytes ${result.bytes} gzip ${result.gzipBytes} items ${result.items} queries ${result.queries} [${result.queryMs.join(", ")}]`
    );
  }
  console.log(
    `walk ${report.walk.pages} pages ${report.walk.rows} rows p50 ${report.walk.p50.toFixed(1)} p95 ${report.walk.p95.toFixed(1)}`
  );
}).pipe(
  Effect.provide(harnessWith(memoryKeyProvider(BENCH_MASTER))),
  Effect.scoped
);

await Effect.runPromise(bench);
process.exit(0);
