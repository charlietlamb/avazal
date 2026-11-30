import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/ai/probability";
import type { MessageType } from "@avazal/schema/ambient/classification";
import {
  DEFAULT_AMBIENT_POLICY,
  TRIGGER_SENSITIVITY,
} from "@avazal/schema/ambient/policy";
import type { AmbientResult } from "../../evals/ambient-scorecard";
import { sensitivityBars, sweepTable } from "../../evals/sensitivity-scorecard";
import { everyBarPasses } from "../../evals/suite";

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

const bugs = (wrong: number) =>
  Array.from({ length: 20 }, (_, index) =>
    result(
      `b${index}`,
      index < wrong ? "other" : "bug",
      between(standard.type.bug, strict.type.bug)
    )
  );

const bar = (results: readonly AmbientResult[], name: string) =>
  sensitivityBars(results).find((found) => found.name === name);

describe("trigger sensitivity scorecard", () => {
  test("each level gates on its own precision target", () => {
    expect(bar(bugs(1), "standard trigger precision")).toMatchObject({
      pass: true,
      value: "95.0% (19/20)",
    });
    expect(bar(bugs(2), "standard trigger precision")).toMatchObject({
      pass: false,
      value: "90.0% (18/20)",
    });
    expect(bar(bugs(2), "relaxed trigger precision")?.pass).toBe(true);
    expect(bar(bugs(2), "strict trigger precision")?.value).toBe(
      "100.0% (0/0)"
    );
    expect(everyBarPasses(sensitivityBars(bugs(2)))).toBe(false);
  });

  test("about topics count towards the level they would fire at", () => {
    const topics = [
      result("t1", undefined, 0, {
        billing: [false, between(relaxed.about, standard.about)],
      }),
      result("t2", undefined, 0, { billing: [true, strict.about] }),
    ];
    expect(bar(topics, "standard trigger precision")?.value).toBe(
      "100.0% (1/1)"
    );
    expect(bar(topics, "relaxed trigger precision")).toMatchObject({
      pass: false,
      value: "50.0% (1/2)",
    });
  });

  test("the sweep reports the lowest stable bar and flags thin evidence", () => {
    const results = [
      ...Array.from({ length: 10 }, (_, index) =>
        result(`hit${index}`, "bug", 0.95)
      ),
      result("miss1", "other", 0.85),
      result("miss2", "other", 0.85),
    ];
    const rows = sweepTable(results).split("\n");
    expect(
      rows.find((row) => row.startsWith("| message_type = bug | relaxed |"))
    ).toContain("| 0.86 | supported |");
    expect(
      rows.find((row) => row.startsWith("| message_type = bug | standard |"))
    ).toContain("| 0.86 | too few positives (10/20), keep the policy bar |");
  });
});
