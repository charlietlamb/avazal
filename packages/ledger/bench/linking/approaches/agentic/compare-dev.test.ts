import { expect, test } from "bun:test";
import { Effect } from "effect";
import { asOfView } from "../../arena/as-of-view";
import { arenaTier } from "../../arena/tiers";
import { runComparison } from "./compare-dev";
import approach from "./index";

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

test("the arena entry point abstains without evidence and makes no Jev calls", async () => {
  const { focals } = await arenaTier("L1", "dev");
  const [focal] = focals;
  if (!focal) {
    throw new Error("Expected an L1 dev focal");
  }
  const decisions = await Effect.runPromise(
    approach.decide(focal, asOfView([], [], focal), {
      model: "unused",
      decide: () => Effect.die("No Jev call expected"),
    })
  );
  expect(decisions).toEqual([]);
});
