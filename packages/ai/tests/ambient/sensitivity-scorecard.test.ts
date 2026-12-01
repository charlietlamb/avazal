import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/ai/probability";
import type { MessageType } from "@avazal/schema/ambient/classification";
import {
  DEFAULT_AMBIENT_POLICY,
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import type { AmbientResult } from "../../evals/ambient-scorecard";
import { sensitivityBars, sweepTable } from "../../evals/sensitivity-scorecard";
import { everyBarPasses, wilson } from "../../evals/suite";

const result = (
  id: string,
  expected: MessageType | undefined,
  bug: number,
  about: Readonly<Record<string, readonly [boolean, number]>> = {}
): AmbientResult => ({
  case: {
    id,
    text: id,
    place: "channel",
    author: "teammate",
    shared: false,
    expected: {
      type: expected,
      about: Object.fromEntries(
        Object.entries(about).map(([topic, [actual]]) => [topic, actual])
      ),
    },
  },
  label: {
    message: { source: "chat", conversationId: "chcv_a", id },
    type: "other",
    typeP: Probability.make(0.5),
    source: "jev",
    policyVersion: DEFAULT_AMBIENT_POLICY.version,
  },
  answers: {
    messageType: {
      bug: Probability.make(bug),
      other: Probability.make(1 - bug),
    },
    about: Object.fromEntries(
      Object.entries(about).map(([topic, [, p]]) => [
        topic,
        Probability.make(p),
      ])
    ),
  },
  calledJev: true,
  latencyMs: 10,
  costUsd: 0.000_01,
});

const { strict, standard, relaxed } = TRIGGER_SENSITIVITY;
const between = (low: number, high: number) => (low + high) / 2;

const bugs = (count: number, wrong: number, bug: number) =>
  Array.from({ length: count }, (_, index) =>
    result(`b${index}`, index < wrong ? "other" : "bug", bug)
  );

const passing = (results: readonly AmbientResult[]) =>
  TriggerSensitivity.literals.filter(
    (sensitivity) =>
      sensitivityBars(results).find(
        ({ name }) => name === `${sensitivity} trigger precision`
      )?.pass
  );

const lowestBar = (results: readonly AmbientResult[], level: string) =>
  sweepTable(results)
    .split("\n")
    .find((row) => row.startsWith(`| message_type | ${level} |`))
    ?.split("|")[6]
    ?.trim();

describe("wilson interval", () => {
  test("matches the textbook bounds", () => {
    const { low, high } = wilson(97, 100);
    expect(low).toBeCloseTo(0.9155, 4);
    expect(high).toBeCloseTo(0.9897, 4);
    expect(wilson(0, 0)).toEqual({ low: 0, high: 1 });
  });
});

describe("trigger sensitivity scorecard", () => {
  const standardOnly = between(standard.type, strict.type);

  test("a level passes only when the 95% lower bound of its precision meets the target", () => {
    expect(passing(bugs(100, 0, standardOnly))).toEqual([
      "standard",
      "relaxed",
    ]);
    expect(passing(bugs(100, 3, standardOnly))).toEqual(["relaxed"]);
    expect(everyBarPasses(sensitivityBars(bugs(100, 3, standardOnly)))).toBe(
      false
    );
  });

  test("a perfect score on too few cases is not enough evidence", () => {
    expect(passing(bugs(20, 0, strict.type))).toEqual([]);
  });

  test("about topics count towards the level they would fire at", () => {
    const topics = [
      result("t1", undefined, 0, {
        billing: [false, between(relaxed.about, standard.about)],
      }),
      result("t2", undefined, 0, { billing: [true, strict.about] }),
    ];
    const value = (name: string) =>
      sensitivityBars(topics).find((found) => found.name === name)?.value;
    expect(value("standard trigger precision")).toStartWith("100.0% (1/1;");
    expect(value("relaxed trigger precision")).toStartWith("50.0% (1/2;");
  });

  test("the sweep reports the lowest bar whose lower bound meets each target, else the most confident bar", () => {
    const results = [
      ...bugs(300, 0, 0.95),
      ...Array.from({ length: 10 }, (_, index) =>
        result(`miss${index}`, "other", 0.85)
      ),
    ];
    expect(lowestBar(results, "relaxed")).toBe("0.51");
    expect(lowestBar(results, "standard")).toBe("0.86");
    expect(lowestBar(results, "strict")).toBe("0.86");
    expect(lowestBar(bugs(100, 0, 0.95), "strict")).toBe("0.51 (below target)");
  });
});
