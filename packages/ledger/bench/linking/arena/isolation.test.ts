import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Glob } from "bun";
import { goldReachable } from "./isolation";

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
