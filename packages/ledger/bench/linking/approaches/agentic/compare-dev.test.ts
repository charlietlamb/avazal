import { expect, test } from "bun:test";
import { Effect } from "effect";
import { arenaTier } from "../../arena/tiers";
import { runComparison } from "./compare-dev";

test("dry L1 comparison accounts for all focals in the cascade stages", async () => {
  const arena = await arenaTier("L1", "dev");
  const report = await Effect.runPromise(runComparison(arena, "dry"));
  const cascade = report.find(({ arm }) => arm === "cascade");
  expect(report.map(({ arm }) => arm)).toEqual([
    "static",
    "agentic",
    "cascade",
  ]);
  expect(
    report.every(({ failed, costUsd }) => failed === 0 && costUsd === 0)
  ).toBe(true);
  expect(
    cascade?.stages?.reduce((sum, { final }) => sum + final.focals, 0)
  ).toBe(arena.focals.length);
  expect(
    cascade?.stages?.reduce((sum, { final }) => sum + final.lookupCount, 0)
  ).toBe(cascade?.lookupCount);
});
