import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { memoryKeyProvider } from "@avazal/crypto/keys/memory-key-provider";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { ConfigProvider, Effect, Redacted } from "effect";
import pg from "pg";
import { BENCH_QUERY } from "../tests/support/bench-org-events";
import { harnessWith } from "../tests/support/harness";
import { benchContext } from "./bench-context";
import { scaleOf, scaleOptions } from "./bench-scale";
import { BENCH_MASTER, ensureOrg } from "./bench-snapshot";
import { endpointReads } from "./endpoint-reads";
import { measureEndpointWrites } from "./endpoint-writes";
import { collector, explainAll } from "./explain";
import { ledgerReads } from "./ledger-reads";
import { makeTransport } from "./ledger-transport";
import { measureWrites } from "./ledger-writes";
import { measureAll } from "./measure";
import { providerConfig } from "./provider-deliveries";
import { providerFixtures } from "./provider-fixtures";
import { finish } from "./report";
import { serveLedger } from "./serve";
import { tableCounts } from "./table-counts";

const { values } = parseArgs({
  options: {
    ...scaleOptions,
    endpoints: { type: "boolean", default: false },
    runs: { type: "string", default: "100" },
    warmup: { type: "string", default: "10" },
    writes: { type: "string", default: "30" },
    query: { type: "string", default: BENCH_QUERY },
    label: { type: "string", default: "local" },
    only: { type: "string", default: "" },
    dir: { type: "string", default: ".e2e/perf" },
  },
});
const runs = { runs: Number(values.runs), warmup: Number(values.warmup) };
const writeRuns = Number(values.writes);

const write = (name: string, value: unknown) =>
  Effect.promise(async () => {
    await mkdir(values.dir, { recursive: true });
    await writeFile(
      join(values.dir, name),
      `${JSON.stringify(value, null, 2)}\n`
    );
  });

const bench = Effect.gen(function* () {
  const { key, cookie, scale } = yield* ensureOrg(
    values.snapshot,
    scaleOf(values)
  );
  const send = makeTransport(yield* serveLedger, { key, cookie });
  const context = yield* benchContext(send, values.query);
  const fixtures = values.endpoints
    ? yield* providerFixtures(cookie)
    : undefined;
  const targets = fixtures ? endpointReads(fixtures) : [];
  const { url } = yield* DatabaseConfig;
  const pool = yield* Effect.acquireRelease(
    Effect.sync(() => new pg.Pool({ connectionString: Redacted.value(url) })),
    (opened) => Effect.promise(() => opened.end())
  );
  const { record, statements } = collector();
  const selected = new RegExp(values.only);
  const reads = yield* measureAll(
    send,
    [...ledgerReads(context), ...targets].filter((read) =>
      selected.test(read.name)
    ),
    runs,
    record
  );
  const writes =
    writeRuns === 0
      ? []
      : yield* fixtures
          ? measureEndpointWrites(
              send,
              fixtures,
              { runs: writeRuns, warmup: runs.warmup },
              record
            )
          : measureWrites(send, context, writeRuns, record);
  yield* write(
    `explain-${values.label}.json`,
    yield* explainAll(pool, statements)
  );
  return yield* finish(
    join(values.dir, `backend-${values.label}.json`),
    {
      mode: "local",
      label: values.label,
      scale,
      tables: yield* tableCounts(pool),
      ...runs,
      writes: writeRuns,
      context,
      ...(fixtures && { endpoints: true }),
    },
    [...reads, ...writes]
  );
});
const program = (
  values.endpoints
    ? Effect.configProviderWith((base) =>
        bench.pipe(
          Effect.withConfigProvider(
            ConfigProvider.orElse(providerConfig, () => base)
          )
        )
      )
    : bench
).pipe(
  Effect.provide(harnessWith(memoryKeyProvider(BENCH_MASTER))),
  Effect.scoped
);

process.exit(await Effect.runPromise(program));
