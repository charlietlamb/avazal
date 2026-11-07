import { describe, expect, test } from "bun:test";
import type {
  HealthItem,
  HealthState,
} from "@avazal/schema/mail/sending/deliverability";
import { summarise, worstOf } from "../../src/domain/health/health";

const item = (id: HealthItem["id"], state: HealthState): HealthItem => ({
  id,
  state,
  title: id,
  detail: "",
  evidence: "",
});

describe("worstOf", () => {
  const cases: [HealthState[], HealthState][] = [
    [[], "not_applicable"],
    [["not_applicable"], "not_applicable"],
    [["good", "not_applicable"], "good"],
    [["good", "not_enough_data"], "not_enough_data"],
    [["not_enough_data", "not_enough_data"], "not_enough_data"],
    [["not_enough_data", "watch"], "watch"],
    [["good", "action", "watch"], "action"],
  ];

  for (const [states, expected] of cases) {
    test(`[${states.join(", ")}] is ${expected}`, () => {
      expect(worstOf(states)).toBe(expected);
    });
  }

  test("not_enough_data never rolls up to good", () => {
    expect(worstOf(["good", "good", "not_enough_data", "good"])).toBe(
      "not_enough_data"
    );
  });
});

describe("summarise", () => {
  test("rolls up the worst state and lists attention items worst first", () => {
    const summary = summarise([
      item("spf", "good"),
      item("dmarc", "watch"),
      item("bounce_rate", "not_enough_data"),
      item("dkim", "action"),
    ]);
    expect(summary.state).toBe("action");
    expect(summary.attention.map((entry) => entry.id)).toEqual([
      "dkim",
      "dmarc",
    ]);
  });

  test("a healthy domain with missing data is not good", () => {
    expect(
      summarise([item("spf", "good"), item("postmaster", "not_enough_data")])
    ).toEqual({ state: "not_enough_data", attention: [] });
  });
});
