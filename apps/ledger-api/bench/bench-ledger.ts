import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { memoryKeyProvider } from "@avazal/crypto/keys/memory-key-provider";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { ConfigProvider, Context, Effect, Layer, Redacted } from "effect";
import pg from "pg";
import { BENCH_QUERY } from "../tests/support/bench-org-events";
import { benchContext } from "./bench-context";
import { benchHarness } from "./bench-harness";
import { scaleOf, scaleOptions } from "./bench-scale";
import { BENCH_MASTER, restoreOrg, saveSnapshot } from "./bench-snapshot";
import { endpointReads } from "./endpoint-reads";
import { measureEndpointWrites } from "./endpoint-writes";
import { collector, explainAll } from "./explain";
import {
  inboxSettingsRead,
  measureInboxSensitivity,
} from "./inbox-sensitivity";
import { populateWaiting, verifyWaiting } from "./inbox-waiting-fixture";
import { ledgerReads } from "./ledger-reads";
import { makeTransport } from "./ledger-transport";
import { measureWrites } from "./ledger-writes";
import { type Measured, measureAll } from "./measure";
import { providerConfig } from "./provider-deliveries";
import { providerFixtures } from "./provider-fixtures";
import { targetProviders } from "./provider-targets";
import { finish } from "./report";
import { serveLedger } from "./serve";
import { tableCounts } from "./table-counts";

const { values } = parseArgs({
  options: {
    ...scaleOptions,
    endpoints: { type: "boolean", default: false },
    "populated-waiting": { type: "boolean", default: false },
    sensitivity: { type: "boolean", default: false },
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

const scaleConfig = scaleOf(values);
const restore = restoreOrg(values.snapshot, scaleConfig);

class RestoredBenchOrg extends Context.Tag("RestoredBenchOrg")<
  RestoredBenchOrg,
  { readonly restored: Effect.Effect.Success<typeof restore> }
>() {}

const bench = Effect.gen(function* () {
  const { restored } = yield* RestoredBenchOrg;
  const { key, cookie, scale } =
    restored ?? (yield* saveSnapshot(values.snapshot, scaleConfig));
  const send = makeTransport(yield* serveLedger, { key, cookie });
  const waiting = values["populated-waiting"]
    ? yield* Effect.zipRight(populateWaiting, verifyWaiting(send))
    : undefined;
  const context = yield* benchContext(send, values.query);
  const fixtures = values.endpoints
    ? yield* providerFixtures(cookie)
    : undefined;
  const extras = [
    ...(fixtures ? endpointReads(fixtures) : []),
    ...(values.sensitivity ? [inboxSettingsRead] : []),
  ];
  const { url } = yield* DatabaseConfig;
  const pool = yield* Effect.acquireRelease(
    Effect.sync(() => new pg.Pool({ connectionString: Redacted.value(url) })),
    (opened) => Effect.promise(() => opened.end())
  );
  const { record, statements } = collector();
  const selected = new RegExp(values.only);
  const selectedReads = [...ledgerReads(context), ...extras].filter((read) =>
    selected.test(read.name)
  );
  const reads = yield* measureAll(send, selectedReads, runs, record);
  const writes: Measured[] = [];
  const writeConfig = { runs: writeRuns, warmup: runs.warmup };
  if (writeRuns > 0) {
    if (fixtures) {
      writes.push(
        ...(yield* measureEndpointWrites(send, fixtures, writeConfig, record))
      );
    } else if (!values.sensitivity) {
      writes.push(...(yield* measureWrites(send, context, writeRuns, record)));
    }
    if (values.sensitivity) {
      writes.push(
        ...(yield* measureInboxSensitivity(send, writeConfig, record))
      );
    }
  }
  yield* write(
    `explain-${values.label}.json`,
    yield* explainAll(pool, statements)
  );
  const status = yield* finish(
    join(values.dir, `backend-${values.label}.json`),
    {
      mode: "local",
      label: values.label,
      scale,
      tables: yield* tableCounts(pool),
      ...runs,
      writes: writeRuns,
      context,
      ...(waiting !== undefined && { waiting }),
      ...(fixtures && { endpoints: true }),
      ...(values.sensitivity && { sensitivity: true }),
    },
    [...reads, ...writes]
  );
  return reads.length === selectedReads.length ? status : 1;
});
const setup = Layer.effect(
  RestoredBenchOrg,
  Effect.map(restore, (restored) => ({ restored }))
);
const benchmarkWith = (fixtures?: ConfigProvider.ConfigProvider) =>
  (fixtures
    ? Effect.configProviderWith((base) =>
        bench.pipe(
          Effect.withConfigProvider(ConfigProvider.orElse(fixtures, () => base))
        )
      )
    : bench
  ).pipe(
    Effect.provide(
      benchHarness(memoryKeyProvider(BENCH_MASTER), setup, fixtures)
    )
  );

const program = Effect.scoped(
  values.endpoints
    ? Effect.flatMap(targetProviders, (targets) =>
        benchmarkWith(ConfigProvider.orElse(targets, () => providerConfig))
      )
    : benchmarkWith()
);

process.exit(await Effect.runPromise(program));
