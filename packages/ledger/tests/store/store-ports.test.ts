import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Glob } from "bun";

const TS_FILE = /\.ts$/;
const ROOT = join(import.meta.dir, "../../../..");
const PORTS = [
  "packages/ledger/src/db/",
  "packages/ledger/src/store/",
  "packages/ledger/src/links/store/",
];

const dataTables = readdirSync(join(ROOT, "packages/ledger/src/db/tables"))
  .map((file) => file.replace(TS_FILE, ""))
  .filter((name) => name !== "oauth");

const querying = new RegExp(
  `\\bledger\\.(${dataTables.map((name) => name.replaceAll("-", "_")).join("|")})\\b|db/tables/(${dataTables.join("|")})\\b`
);

test("only the ledger's Postgres layers query ledger tables", async () => {
  const offenders: string[] = [];
  for await (const path of new Glob("{apps,packages}/*/src/**/*.{ts,tsx}").scan(
    ROOT
  )) {
    const isPort = PORTS.some((port) => path.startsWith(port));
    if (
      !(isPort || path.endsWith(".test.ts")) &&
      querying.test(await Bun.file(join(ROOT, path)).text())
    ) {
      offenders.push(path);
    }
  }
  expect(offenders).toEqual([]);
});

test("the guard recognises a ledger table query", () => {
  expect(querying.test("select 1 from ledger.events e")).toBe(true);
  expect(querying.test('import { edges } from "../db/tables/edges"')).toBe(
    true
  );
  expect(querying.test("select 1 from ledger.oauth_client")).toBe(false);
});
