import { describe, expect, test } from "bun:test";
import { Effect, Layer } from "effect";
import { everyBarPasses } from "../../evals/suite";
import {
  triggerDescribeCases,
  triggerDescribeSuite,
} from "../../evals/suites/trigger-describe";
import type { TriggerDescribeCase } from "../../evals/trigger-describe/case";
import {
  EvalKeysLive,
  EvalLookupsLive,
} from "../../evals/trigger-describe/directory";
import { expectedFields } from "../../evals/trigger-describe/expected";
import { makeDraftModelScripted } from "../../src/services/drafts/draft-model-scripted";
import { TriggerDescriberLive } from "../../src/services/triggers/trigger-describer-live";
import { answer, rule } from "./describer-harness";

const load = () => Effect.runPromise(triggerDescribeCases);

const perfect = (testCase: TriggerDescribeCase) => {
  if (testCase.expect.kind === "Clarify") {
    return answer({ _tag: "Clarify", question: "Which one?", choices: [] });
  }
  const { agent, when, routes } = testCase.expect;
  return answer(
    rule({ ...(agent === undefined ? {} : { agent }), when, routes })
  );
};

const scoreWith = async (
  script: (testCase: TriggerDescribeCase) => ReturnType<typeof answer>
) => {
  const cases = await load();
  const scripted = makeDraftModelScripted(() => ({
    _tag: "Unavailable",
    reason: "unused",
  }));
  scripted.scriptObject(...cases.map(script));
  const results = await Effect.forEach(cases, triggerDescribeSuite.run).pipe(
    Effect.provide(
      TriggerDescriberLive.pipe(
        Layer.provide(
          Layer.mergeAll(scripted.layer, EvalKeysLive, EvalLookupsLive)
        )
      )
    ),
    Effect.runPromise
  );
  return triggerDescribeSuite.score(results).bars;
};

describe("trigger-describe case file", () => {
  test("holds 48 cases: the 8 TV rules, 10 Clarify and 10 post negatives", async () => {
    const cases = await load();
    expect(cases).toHaveLength(48);
    expect(new Set(cases.map(({ id }) => id)).size).toBe(48);
    expect(cases.filter(({ id }) => id.startsWith("tv-"))).toHaveLength(8);
    expect(cases.filter(({ expect: e }) => e.kind === "Clarify")).toHaveLength(
      10
    );
    expect(cases.filter(({ postNegative }) => postNegative)).toHaveLength(10);
  });

  test("a post negative never expects a post route", async () => {
    const negatives = (await load()).filter(({ postNegative }) => postNegative);
    expect(
      negatives.flatMap(({ expect: e }) =>
        e.kind === "Drafted" ? e.routes : []
      )
    ).not.toContainEqual(expect.objectContaining({ mode: "post" }));
  });

  test("every edit names an earlier drafted case as its base", async () => {
    const cases = await load();
    const edits = cases.filter(({ base }) => base !== undefined);
    expect(edits.map(({ id }) => id)).toEqual([
      "edit-01",
      "edit-02",
      "edit-03",
      "edit-04",
    ]);
    expect(
      edits.map(({ base }) =>
        cases.some(
          (candidate) =>
            candidate.id === base && candidate.expect.kind === "Drafted"
        )
      )
    ).toEqual([true, true, true, true]);
  });

  test("every drafted expectation resolves against the fixture directory", async () => {
    const cases = await load();
    expect(
      cases
        .filter(({ expect: e }) => e.kind === "Drafted")
        .map((testCase) => expectedFields(testCase)._tag)
    ).toEqual(
      cases.filter(({ expect: e }) => e.kind === "Drafted").map(() => "Some")
    );
  });
});

describe("trigger-describe scoring", () => {
  test("a model that gets every case right passes every bar", async () => {
    const bars = await scoreWith(perfect);
    expect(bars.map(({ name, value }) => [name, value])).toEqual([
      ["exact fields", "100.0%"],
      ["Clarify precision", "100.0%"],
      ["Clarify recall", "100.0%"],
      ["post negatives drafted", "100.0%"],
    ]);
    expect(everyBarPasses(bars)).toBe(true);
  });

  test("a model that only asks questions fails the field, precision and negative bars", async () => {
    const bars = await scoreWith(() =>
      answer({ _tag: "Clarify", question: "Which one?", choices: [] })
    );
    expect(bars.filter(({ pass }) => !pass).map(({ name }) => name)).toEqual([
      "exact fields",
      "Clarify precision",
      "post negatives drafted",
    ]);
  });

  test("a model that never asks fails the Clarify recall bar", async () => {
    const bars = await scoreWith((testCase) =>
      testCase.expect.kind === "Clarify"
        ? answer(
            rule({
              when: { kind: "message", type: ["bug"] },
              routes: [],
            })
          )
        : perfect(testCase)
    );
    expect(bars.filter(({ pass }) => !pass).map(({ name }) => name)).toEqual([
      "Clarify recall",
    ]);
  });

  test("a wrong agent costs exact fields", async () => {
    const bars = await scoreWith((testCase) =>
      testCase.id === "tv-1" || testCase.id === "tv-8"
        ? answer(
            rule({
              agent: "Capy",
              when: { kind: "message", type: ["bug"] },
              routes: [],
            })
          )
        : perfect(testCase)
    );
    expect(bars[0]?.value).not.toBe("100.0%");
  });
});
