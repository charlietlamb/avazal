import { describe, expect, test } from "bun:test";
import { Effect, Layer } from "effect";
import { FakeJudgeLive } from "../../src/links/fake-judge";
import { LinkPolicyDefault } from "../../src/links/policy";
import { showcaseCopy } from "../fixtures/linking/showcase-copy";
import { type HardRunOptions, hardWorld, runOn } from "./run-hard";

const world = hardWorld(200);

const run = (options: HardRunOptions = {}) =>
  Effect.runPromise(
    runOn(world, options).pipe(
      Effect.provide(Layer.merge(LinkPolicyDefault, FakeJudgeLive))
    )
  );

const full = await run();
const test_ = full.graph("test");

const precision = (key: string) => test_.sameWorkByTier[key]?.precision ?? 0;
const reach = (evidence: string, tier: "trustedReach" | "suggestedReach") =>
  test_.reach[evidence]?.[tier] ?? 0;

describe("runLinker on the held-out hard set", () => {
  test("trusted links stay precise and explicit evidence is found", () => {
    expect(precision("extracted/bridge")).toBeGreaterThanOrEqual(0.99);
    expect(test_.workItems.trusted.precision ?? 0).toBeGreaterThanOrEqual(0.99);
    for (const evidence of ["closing-word", "thread", "session-payload"]) {
      expect(reach(evidence, "trustedReach")).toBeGreaterThanOrEqual(0.95);
    }
    expect(reach("branch", "trustedReach")).toBeGreaterThanOrEqual(0.9);
  });

  test("suggestions are precise and recover implicit links", () => {
    expect(precision("inferred/bridge")).toBeGreaterThanOrEqual(0.95);
    expect(reach("url", "suggestedReach")).toBeGreaterThanOrEqual(0.85);
    expect(reach("caption-number", "suggestedReach")).toBeGreaterThanOrEqual(
      0.3
    );
    expect(
      test_.workItems.withSuggestions.precision ?? 0
    ).toBeGreaterThanOrEqual(0.97);
    expect(test_.workItems.withSuggestions.recall ?? 0).toBeGreaterThan(
      test_.workItems.trusted.recall ?? 1
    );
  });

  test("identity joins only apply on verified email", () => {
    expect(test_.identity.emitted.extracted?.precision).toBe(1);
    expect(
      full.result.rows
        .filter(
          (row) =>
            row.assertion.rel === "same_person" &&
            row.assertion.tier === "extracted"
        )
        .every((row) => row.assertion.method === "verified-email")
    ).toBe(true);
  });

  test("the showcase thread is suggested for the caption's PR and never the decoy", () => {
    const chosen = full.result.decisions.filter((d) => d.chosen);
    const thread = chosen.find(
      (d) =>
        d.target.endsWith(`/pull/${showcaseCopy.pr.number}`) &&
        d.sourceKind === "thread"
    );
    expect(thread?.target).toBe(
      `github:northwind/billing-api/pull/${showcaseCopy.pr.number}`
    );
    expect(
      chosen.some(
        (d) =>
          d.target === `github:northwind/web-app/pull/${showcaseCopy.pr.number}`
      )
    ).toBe(false);
    expect(
      full.result.rows.some(
        (row) =>
          row.assertion.rel === "part_of" &&
          row.assertion.from === thread?.source &&
          row.assertion.tier === "extracted"
      )
    ).toBe(false);
  });

  test("ablations remove exactly their stage", async () => {
    const noJudge = await run({ linker: { ablate: { judge: true } } });
    expect(noJudge.result.calls).toEqual([]);
    expect(
      noJudge.result.rows.filter((row) => row.assertion.method === "judge")
    ).toEqual([]);
    const noInference = await run({ linker: { ablate: { inference: true } } });
    expect(
      noInference.result.rows.filter(
        (row) =>
          row.assertion.tier === "inferred" &&
          row.assertion.rel !== "same_person"
      )
    ).toEqual([]);
    expect(
      noInference.graph("test").sameWorkByTier["extracted/bridge"]?.precision ??
        0
    ).toBeGreaterThanOrEqual(0.99);
    const extract = await run({ linker: { freeText: "extract" } });
    const extractScore = extract.graph("test");
    expect(extractScore.reach.url?.trustedReach ?? 0).toBeGreaterThan(
      reach("url", "trustedReach")
    );
    expect(
      extractScore.sameWorkByTier["extracted/bridge"]?.precision ?? 1
    ).toBeLessThan(precision("extracted/bridge"));
  });
});
