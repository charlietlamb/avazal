import { afterAll } from "bun:test";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  adminDatabaseUrl,
  adminQuery,
  TEST_DATABASE_PREFIX,
} from "@avazal/testing/test-database-config";
import { Effect } from "effect";
import pg from "pg";

const DATABASE_NAME = /\/[^/]*$/;

export const createAgentDatabase = async () => {
  const adminUrl = Effect.runSync(adminDatabaseUrl);
  const name = `${TEST_DATABASE_PREFIX}agent_${randomBytes(4).toString("hex")}`;
  const url = adminUrl.replace(DATABASE_NAME, `/${name}`);
  await Effect.runPromise(adminQuery(adminUrl, `CREATE DATABASE "${name}"`));
  Bun.spawnSync(
    [
      process.execPath,
      fileURLToPath(import.meta.resolve("@workflow/world-postgres/cli")),
    ],
    { env: { ...process.env, WORKFLOW_POSTGRES_URL: url } }
  );
  afterAll(() =>
    Effect.runPromise(
      adminQuery(adminUrl, `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
    )
  );
  return url;
};

export const agentPids = () =>
  Bun.spawnSync([
    "pgrep",
    "-P",
    String(process.pid),
    "-f",
    "ledger-eve-process.ts",
  ])
    .stdout.toString()
    .trim()
    .split("\n")
    .filter(Boolean);

export const queryAgent = <Row extends object>(
  url: string,
  text: string,
  values: readonly unknown[] = []
) =>
  Effect.promise(async () => {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    try {
      const { rows } = await client.query<Row>(text, [...values]);
      return rows;
    } finally {
      await client.end();
    }
  });
