import { describe, expect, test } from "bun:test";
import { Probability } from "@avazal/schema/ai/probability";
import type { MessageType } from "@avazal/schema/ambient/classification";
import { DEFAULT_AMBIENT_POLICY } from "@avazal/schema/ambient/policy";
import type { AmbientCase } from "../../evals/ambient-case";
import { type AmbientResult, ambientBars } from "../../evals/ambient-scorecard";
import { everyBarPasses } from "../../evals/suite";

const result = (
  id: string,
  expected: AmbientCase["expected"],
  got: { readonly type: MessageType; readonly asksActionP: number }
): AmbientResult => ({
  case: {
    id,
    text: id,
    place: "channel",
    author: "teammate",
    shared: false,
    expected,
  },
  label: {
    message: { source: "chat", conversationId: "chcv_a", id },
    type: got.type,
    typeP: Probability.make(0.9),
    asksActionP: Probability.make(got.asksActionP),
    source: "jev",
    policyVersion: DEFAULT_AMBIENT_POLICY.version,
  },
  calledJev: true,
  latencyMs: 10,
  costUsd: 0.000_01,
});

const bar = (results: readonly AmbientResult[], name: string) =>
  ambientBars(results).find((b) => b.name === name);

const bugs = (wrong: number) =>
  Array.from({ length: 10 }, (_, index) =>
    result(
      `b${index}`,
      { type: index < wrong ? "other" : "bug", asksAction: false },
      { type: "bug", asksActionP: 0.1 }
    )
  );

describe("ambient scorecard", () => {
  test("JV-06: bug precision gates at 0.85", () => {
    expect(bar(bugs(1), "message_type = bug precision")?.pass).toBe(true);
    expect(bar(bugs(2), "message_type = bug precision")).toMatchObject({
      pass: false,
      value: "80.0% (8/10)",
    });
    expect(everyBarPasses(ambientBars(bugs(2)))).toBe(false);
  });

  test("JV-06: asks_action precision gates at 0.8 on the policy threshold", () => {
    const asks = [
      result("a1", { asksAction: true }, { type: "request", asksActionP: 0.9 }),
      result("a2", { asksAction: true }, { type: "request", asksActionP: 0.8 }),
      result("a3", { asksAction: false }, { type: "other", asksActionP: 0.76 }),
      result("a4", { asksAction: false }, { type: "other", asksActionP: 0.74 }),
    ];
    expect(bar(asks, "asks_action precision")).toMatchObject({
      pass: false,
      value: "66.7% (2/3)",
    });
    expect(bar(asks, "asks_action recall (reported)")?.pass).toBe(true);
  });

  test("unlabelled dimensions are left out of precision", () => {
    const loose = [
      result("u1", {}, { type: "bug", asksActionP: 0.9 }),
      result("u2", { type: "bug" }, { type: "bug", asksActionP: 0.9 }),
    ];
    expect(bar(loose, "message_type = bug precision")?.value).toBe(
      "100.0% (1/1)"
    );
    expect(bar(loose, "asks_action precision")?.value).toBe("100.0% (0/0)");
  });
});
