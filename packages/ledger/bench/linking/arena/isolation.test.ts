import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Glob } from "bun";
import { approachLeaks, directReads, goldReachable } from "./isolation";

const BENCH = resolve(import.meta.dir, "..");
const surface = [
  "contract.ts",
  "as-of-view.ts",
  "embedder.ts",
  "baseline.ts",
  "jev.ts",
  "spend-ledger.ts",
].map((file) => join(import.meta.dir, file));
const approaches = [
  ...new Glob("approaches/**/*.ts").scanSync({ cwd: BENCH, absolute: true }),
];

test("approaches and the surface they may import cannot reach gold, corpora or confirm data", () => {
  expect(goldReachable([...surface, ...approaches])).toEqual([]);
});

test("the runtime check passes the baseline and flags direct or computed file reads", () => {
  expect(approachLeaks("baseline")).toEqual([]);
  const dir = mkdtempSync(join(tmpdir(), "arena-reads-"));
  const sources = {
    "fs.ts": 'import { readFileSync } from "node:fs";\nvoid readFileSync;\n',
    "bun.ts": "export const read = (p: string) => Bun.file(p).text();\n",
    "dynamic.ts":
      'const name = ["..", "corpus"].join("/");\nexport const load = () => import(name);\n',
    "clean.ts": "export const answer = 42;\n",
  };
  const flagged = Object.entries(sources).map(([name, source]) => {
    const file = join(dir, name);
    writeFileSync(file, source);
    return [name, directReads(file).length > 0];
  });
  expect(Object.fromEntries(flagged)).toEqual({
    "fs.ts": true,
    "bun.ts": true,
    "dynamic.ts": true,
    "clean.ts": false,
  });
});

test("the boundary check catches an approach that imports gold through another module", () => {
  const dir = mkdtempSync(join(tmpdir(), "arena-isolation-"));
  const helper = join(dir, "helper.ts");
  const entry = join(dir, "index.ts");
  writeFileSync(
    helper,
    `export { pairedSuite } from "${join(BENCH, "paired-suite")}";\n`
  );
  writeFileSync(
    entry,
    'import { pairedSuite } from "./helper";\nvoid pairedSuite;\n'
  );
  expect(goldReachable([entry])).toEqual([
    expect.stringContaining("paired-suite.ts"),
  ]);
});
