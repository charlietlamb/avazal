import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { Effect, Redacted, Schedule } from "effect";
import { type BenchScale, seedBenchOrg } from "../tests/support/bench-org";

const PG_BIN = process.env.PG_BIN ?? "/usr/lib/postgresql/16/bin";

export const BENCH_MASTER = Buffer.alloc(32, 7);

interface BenchOrg {
  readonly cookie: string;
  readonly key: string;
  readonly scale: BenchScale;
}

const run = (tool: string, args: readonly string[]) =>
  Effect.tryPromise({
    try: async () => {
      const child = Bun.spawn(
        [Bun.which(tool) ?? join(PG_BIN, tool), ...args],
        { stderr: "pipe" }
      );
      if ((await child.exited) !== 0) {
        throw new Error(`${tool}: ${await new Response(child.stderr).text()}`);
      }
    },
    catch: (cause) => cause as Error,
  });

const databaseUrl = Effect.map(DatabaseConfig, ({ url }) =>
  Redacted.value(url)
);

export const saveSnapshot = (dir: string, scale: BenchScale) =>
  Effect.gen(function* () {
    const { key, session } = yield* seedBenchOrg(scale);
    yield* Effect.promise(() => mkdir(dir, { recursive: true }));
    yield* run("pg_dump", [
      "--data-only",
      "--format=custom",
      "--exclude-schema=drizzle",
      `--file=${join(dir, "seed.dump")}`,
      yield* databaseUrl,
    ]);
    const org: BenchOrg = { key, cookie: session.tokenCookie, scale };
    yield* Effect.promise(() =>
      writeFile(join(dir, "seed.json"), JSON.stringify(org))
    );
    return org;
  });

const EMPTY_TABLES = `do $$ declare t record; begin
  for t in select schemaname, tablename from pg_tables
    where schemaname not in ('pg_catalog', 'information_schema', 'drizzle')
  loop execute format('truncate %I.%I cascade', t.schemaname, t.tablename); end loop;
end $$`;

const loadSnapshot = (dir: string) =>
  Effect.gen(function* () {
    yield* run("psql", [yield* databaseUrl, "-qc", EMPTY_TABLES]).pipe(
      Effect.retry({ times: 10, schedule: Schedule.spaced("500 millis") })
    );
    yield* run("pg_restore", [
      "--data-only",
      "--disable-triggers",
      "--single-transaction",
      `--dbname=${yield* databaseUrl}`,
      join(dir, "seed.dump"),
    ]);
    yield* run("psql", [
      yield* databaseUrl,
      "-qc",
      "delete from ledger.link_jobs; analyze",
    ]);
  });

const savedOrg = (dir: string) =>
  Effect.promise(async () => {
    const path = join(dir, "seed.json");
    return existsSync(path)
      ? (JSON.parse(await readFile(path, "utf8")) as BenchOrg)
      : undefined;
  });

const sameScale = (saved: BenchScale, wanted: BenchScale) =>
  saved.events === wanted.events &&
  saved.people === wanted.people &&
  saved.asks === wanted.asks;

export const restoreOrg = (dir: string, scale: BenchScale) =>
  Effect.gen(function* () {
    const saved = yield* savedOrg(dir);
    if (saved && sameScale(saved.scale, scale)) {
      yield* loadSnapshot(dir);
      return saved;
    }
    return;
  });

export const ensureOrg = (dir: string, scale: BenchScale) =>
  Effect.flatMap(restoreOrg(dir, scale), (saved) =>
    saved ? Effect.succeed(saved) : saveSnapshot(dir, scale)
  );
