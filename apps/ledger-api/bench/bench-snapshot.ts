import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { Effect, Redacted } from "effect";
import { seedBenchOrg } from "../tests/support/bench-org";

const PG_BIN = process.env.PG_BIN ?? "/usr/lib/postgresql/16/bin";

export const BENCH_MASTER = Buffer.alloc(32, 7);

const run = (tool: string, args: readonly string[]) =>
  Effect.promise(async () => {
    const child = Bun.spawn([Bun.which(tool) ?? join(PG_BIN, tool), ...args], {
      stderr: "pipe",
    });
    if ((await child.exited) !== 0) {
      throw new Error(`${tool}: ${await new Response(child.stderr).text()}`);
    }
  });

const databaseUrl = Effect.map(DatabaseConfig, ({ url }) =>
  Redacted.value(url)
);

export const saveSnapshot = (dir: string, events: number) =>
  Effect.gen(function* () {
    const { key } = yield* seedBenchOrg(events);
    yield* Effect.promise(() => mkdir(dir, { recursive: true }));
    yield* run("pg_dump", [
      "--data-only",
      "--format=custom",
      "--exclude-schema=drizzle",
      `--file=${join(dir, "seed.dump")}`,
      yield* databaseUrl,
    ]);
    yield* Effect.promise(() =>
      writeFile(join(dir, "seed.json"), JSON.stringify({ key, events }))
    );
    return key;
  });

const EMPTY_TABLES = `do $$ declare t record; begin
  for t in select schemaname, tablename from pg_tables
    where schemaname not in ('pg_catalog', 'information_schema', 'drizzle')
  loop execute format('truncate %I.%I cascade', t.schemaname, t.tablename); end loop;
end $$`;

export const loadSnapshot = (dir: string) =>
  Effect.gen(function* () {
    yield* run("psql", [yield* databaseUrl, "-qc", EMPTY_TABLES]);
    yield* run("pg_restore", [
      "--data-only",
      "--disable-triggers",
      "--single-transaction",
      `--dbname=${yield* databaseUrl}`,
      join(dir, "seed.dump"),
    ]);
    yield* run("psql", [yield* databaseUrl, "-qc", "analyze"]);
    const saved = yield* Effect.promise(() =>
      readFile(join(dir, "seed.json"), "utf8")
    );
    return (JSON.parse(saved) as { key: string }).key;
  });
