import { describe, expect, test } from "bun:test";
import type { HealthState } from "@avazal/schema/mail/sending/deliverability";
import { rateState, wilson } from "../src/domain/rate";

const rounded = (count: number, total: number) => {
  const { lower, upper } = wilson(count, total);
  return [Number(lower.toFixed(4)), Number(upper.toFixed(4))];
};

describe("wilson", () => {
  test("bounds match the 95 percent score interval", () => {
    expect(rounded(0, 50)).toEqual([0, 0.0714]);
    expect(rounded(1, 212)).toEqual([0.0008, 0.0262]);
    expect(rounded(10, 10)).toEqual([0.7225, 1]);
  });

  test("an empty sample spans every rate", () => {
    expect(wilson(0, 0)).toEqual({ lower: 0, upper: 1 });
  });
});

describe("rateState", () => {
  const cases: [number, number, number, HealthState][] = [
    [0, 0, 0.02, "not_enough_data"],
    [0, 50, 0.02, "not_enough_data"],
    [0, 50, 0.1, "good"],
    [1, 212, 0.02, "not_enough_data"],
    [1, 212, 0.03, "good"],
    [10, 10, 0.02, "action"],
    [3, 100, 0.02, "watch"],
    [0, 500, 0.01, "good"],
  ];

  for (const [count, total, threshold, expected] of cases) {
    test(`${count} of ${total} against ${threshold} is ${expected}`, () => {
      expect(rateState(count, total, threshold)).toBe(expected);
    });
  }
});
