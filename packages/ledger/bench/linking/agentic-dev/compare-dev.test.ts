import { expect, test } from "bun:test";
import { Effect } from "effect";
import { FakeJudgeLive } from "../../../src/links/fake-judge";
import { JudgeError, LinkJudge } from "../../../src/links/judge";
import { LinkEmbedder } from "../../../src/links/semantic";
import approach from "../approaches/agentic/index";
import { asOfView } from "../arena/as-of-view";
import { approachLeaks } from "../arena/isolation";
import { arenaTier } from "../arena/tiers";
import { runComparison } from "./compare-dev";
import { compare } from "./comparison";
import { comparisonReport } from "./report";
import { sweep } from "./sweep";

test("dry L1 comparison accounts for all focals in the cascade stages", async () => {
  const arena = arenaTier("L1", "dev");
  const report = await Effect.runPromise(runComparison(arena, "dry", "test"));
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
  const { focals } = arenaTier("L1", "dev");
  const [focal] = focals;
  if (!focal) {
    throw new Error("Expected an L1 dev focal");
  }
  const decisions = await Effect.runPromise(
    approach
      .decide(focal, asOfView([], [], focal), {
        model: "unused",
        decide: () => Effect.die("No Jev call expected"),
      })
      .pipe(
        Effect.provideService(LinkEmbedder, {
          model: "unused",
          embed: () => Effect.die("No embedding expected"),
        })
      )
  );
  expect(decisions).toEqual([]);
});

test("all three dry repeats cover the same dev focals and respect each lookup budget", async () => {
  const arena = arenaTier("L1", "dev");
  for (const repeat of [0, 1, 2]) {
    const report = await Effect.runPromise(
      sweep(arena, repeat).pipe(Effect.provide(FakeJudgeLive))
    );
    expect(report.map(({ point }) => point)).toEqual([
      "lookup-0",
      "lookup-1",
      "lookup-3",
      "lookup-5",
      "lookup-8",
      "cascade-0.2",
      "cascade-0.35",
      "cascade-0.5",
      "cascade-0.35-verify",
    ]);
    for (const point of report) {
      expect(point.focals).toBe(arena.focals.length);
      expect(point.rows.map(({ subject }) => subject)).toEqual(
        arena.focals.map(({ subject }) => subject)
      );
      expect(point.rows.flatMap(({ calls }) => calls)).toHaveLength(
        point.jevCalls
      );
      expect(point.costUsd).toBe(0);
      expect(point.failed).toBe(0);
      expect(point.lookupCount).toBeLessThanOrEqual(
        point.routed * point.trial.maxLookups
      );
    }
  }
});

test("the arena guard accepts the agentic approach without its dev harness", () => {
  expect(approachLeaks("agentic")).toEqual([]);
});

test("judge failures are separate from abstentions", async () => {
  const arena = arenaTier("L1", "dev");
  const paired = await Effect.runPromise(
    compare(arena).pipe(
      Effect.provideService(LinkJudge, {
        model: "failing-test",
        decide: () => Effect.fail(new JudgeError({ reason: "test failure" })),
      })
    )
  );
  const report = comparisonReport(arena, paired);
  for (const arm of report) {
    expect(arm.failed).toBeGreaterThan(0);
    expect(arm.failedCalls).toBe(arm.failed);
    expect(arm.scored).toBe(arm.focals - arm.failed);
    expect(arm.abstained).toBe(arm.scored);
  }
});
