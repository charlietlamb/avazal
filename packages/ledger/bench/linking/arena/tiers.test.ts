import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { arenaTier } from "./tiers";

const UNAVAILABLE = /not available/u;
const transpiler = new Bun.Transpiler({ loader: "ts" });
const importsOf = (file: string) =>
  transpiler.scanImports(readFileSync(join(import.meta.dir, file), "utf8"));

test("L4 is withdrawn until its corpus is built split-first", () => {
  expect(() => arenaTier("L4", "dev")).toThrow(UNAVAILABLE);
  expect(
    importsOf("tiers.ts").some(({ path }) => path.includes("avazal"))
  ).toBe(false);
});

test("L2 dev is built split-first with at least 500 focals across families", () => {
  const { world, focals, familyOf } = arenaTier("L2", "dev");
  expect(focals.length).toBeGreaterThanOrEqual(500);
  expect(new Set(world.set.workItems.map(({ split }) => split))).toEqual(
    new Set(["dev"])
  );
  expect(new Set(focals.map(familyOf)).size).toBeGreaterThanOrEqual(10);
});

test("the frozen confirm config is only ever loaded lazily", () => {
  for (const file of ["run.ts", "baseline.ts", "jev.ts"]) {
    expect(
      importsOf(file).filter(
        ({ path, kind }) =>
          path.includes("frozen-confirm") && kind !== "dynamic-import"
      )
    ).toEqual([]);
  }
});
