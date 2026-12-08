import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const TS_FILE = /\.ts$/;
const SOURCE = /\.tsx?$/;
const ROOT = join(import.meta.dir, "../../../..");
const PORTS = [
  "packages/ledger/src/db/",
  "packages/ledger/src/intake/versions/",
  "packages/ledger/src/store/",
  "packages/ledger/src/links/store/",
  "packages/ledger/src/links/jobs/store/",
  "packages/ledger/src/links/judge/store/",
  "packages/ledger/src/intake/store/",
  "packages/ledger/src/identity/match/store/",
  "packages/ledger/src/sources/github/install/github-connections.ts",
  "packages/ledger/src/sources/github/install/github-identity.ts",
  "packages/ledger/src/sources/github/install/github-ingress-store.ts",
  "packages/ledger/src/sources/github/install/github-repo-choice.ts",
  "packages/ledger/src/sources/gmail/gmail-connections.ts",
  "packages/ledger/src/sources/gmail/gmail-people.ts",
  "packages/ledger/src/sources/gmail/gmail-mailboxes.ts",
  "packages/ledger/src/sources/linear/install/linear-connections.ts",
  "packages/ledger/src/sources/linear/install/linear-teams.ts",
  "packages/ledger/src/sources/slack/store/",
  "packages/ledger/src/work/store/",
  "packages/ledger/src/asks/store/",
  "packages/ledger/src/inbox/store/",
  "packages/ledger/src/triggers/store/",
  "packages/ledger/src/sent/store/",
];

const dataTables = readdirSync(join(ROOT, "packages/ledger/src/db/tables"))
  .map((file) => file.replace(TS_FILE, ""))
  .filter((name) => name !== "oauth");

const querying = new RegExp(
  `\\bledger\\.(${dataTables.map((name) => name.replaceAll("-", "_")).join("|")})\\b|db/tables/(${dataTables.join("|")})\\b`
);

const destroying = /\.destroy(Key)?\(/;

const NO_MATCH = 1;

const filesContaining = (needles: readonly string[], ...paths: string[]) => {
  const grep = Bun.spawnSync(
    [
      "git",
      "grep",
      "--untracked",
      "-lF",
      ...needles.flatMap((needle) => ["-e", needle]),
      "--",
      ...paths,
    ],
    { cwd: ROOT }
  );
  if (!grep.success && grep.exitCode !== NO_MATCH) {
    throw new Error(`git grep failed: ${grep.stderr.toString()}`);
  }
  return grep.stdout
    .toString()
    .split("\n")
    .filter((path) => SOURCE.test(path) && !path.endsWith(".test.ts"));
};

const offenders = (pattern: RegExp, paths: readonly string[]) =>
  paths.filter((path) => pattern.test(readFileSync(join(ROOT, path), "utf8")));

test("only the ledger's Postgres layers query ledger tables", () => {
  const candidates = filesContaining(
    ["ledger.", "db/tables/"],
    ":(glob)apps/*/src/**",
    ":(glob)packages/*/src/**"
  ).filter((path) => !PORTS.some((port) => path.startsWith(port)));
  expect(offenders(querying, candidates)).toEqual([]);
});

test("the ledger never destroys a key: erasure writes its tombstone first", () => {
  expect(
    offenders(destroying, filesContaining([".destroy"], "packages/ledger/src"))
  ).toEqual([]);
});

test("the guards recognise a ledger table query and a key destruction", () => {
  expect(querying.test("select 1 from ledger.events e")).toBe(true);
  expect(querying.test('import { edges } from "../db/tables/edges"')).toBe(
    true
  );
  expect(querying.test("select 1 from ledger.oauth_client")).toBe(false);
  expect(destroying.test("keyring.destroy(scope)")).toBe(true);
  expect(destroying.test("keyring.destroyKey(id)")).toBe(true);
});
