import { describe, expect, test } from "bun:test";
import { integerPoint, type Relation, Undecided } from "./integer";

const weighted: Relation = {
  atMost: false,
  terms: [
    ["x", 4],
    ["y", 6],
    ["z", -1],
  ],
};

describe("integer search", () => {
  test("Sol's 4x + 6y = z: no whole numbers reach an odd z", () => {
    expect(integerPoint([weighted], new Map([["z", [5, 5]]]))).toBeUndefined();
    const point = integerPoint([weighted], new Map([["z", [10, 10]]]));
    expect(point?.get("z")).toBe(10);
    expect(
      4 * (point?.get("x") ?? Number.NaN) + 6 * (point?.get("y") ?? Number.NaN)
    ).toBe(10);
  });

  test("a parity contradiction is never reported as feasible", () => {
    const parity: Relation = {
      atMost: false,
      terms: [
        ["x", 2],
        ["y", -2],
        ["one", -1],
      ],
    };
    const search = () => integerPoint([parity], new Map([["one", [1, 1]]]));
    try {
      expect(search()).toBeUndefined();
    } catch (error) {
      expect(error).toBeInstanceOf(Undecided);
    }
  });
});
