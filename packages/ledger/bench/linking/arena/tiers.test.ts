import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { arenaTier } from "./tiers";

const transpiler = new Bun.Transpiler({ loader: "ts" });
const importsOf = (file: string) =>
  transpiler.scanImports(readFileSync(join(import.meta.dir, file), "utf8"));

test("L4 dev and test are built split-first from Avazal history and never overlap in time", async () => {
  const dev = await arenaTier("L4", "dev");
  const test = await arenaTier("L4", "test");
  const times = (arena: typeof dev) =>
    arena.world.inputs.map(({ occurredAt }) => new Date(occurredAt).getTime());
  const latestDev = Math.max(...times(dev));
  const earliestTest = Math.min(...times(test));
  expect(dev.focals.length).toBeGreaterThan(500);
  expect(latestDev).toBeLessThan(earliestTest);
  const devSubjects = new Set(dev.world.inputs.map(({ subject }) => subject));
  expect(
    test.world.inputs.filter(({ subject }) => devSubjects.has(subject))
  ).toEqual([]);
});

test("L2 dev is built split-first with at least 500 focals across families", async () => {
  const { world, focals, familyOf } = await arenaTier("L2", "dev");
  expect(focals.length).toBeGreaterThanOrEqual(500);
  expect(new Set(world.set.workItems.map(({ split }) => split))).toEqual(
    new Set(["dev"])
  );
  expect(new Set(focals.map(familyOf)).size).toBeGreaterThanOrEqual(10);
});

test("L3 dev is conversation-rich: 500+ focals over six families with gold and controls", async () => {
  const { world, focals, familyOf } = await arenaTier("L3", "dev");
  expect(focals.length).toBeGreaterThanOrEqual(500);
  expect(new Set(focals.map(familyOf))).toEqual(
    new Set([
      "thread-spread",
      "subject-pivot",
      "multi-day",
      "id-free",
      "release",
      "negative",
    ])
  );
  const linked = new Set(
    world.truth.links.map(({ fromSubject }) => fromSubject)
  );
  expect(
    focals.filter(({ subject }) => linked.has(subject)).length
  ).toBeGreaterThan(300);
  expect(new Set(world.set.workItems.map(({ split }) => split))).toEqual(
    new Set(["dev"])
  );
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
