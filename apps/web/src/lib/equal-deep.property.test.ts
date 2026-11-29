import { expect, test } from "bun:test";
import { FastCheck as fc } from "effect";
import { equalDeep } from "@/lib/equal-deep";

const SEED = 20_261_129;
const RUNS = 300;

const value = fc.letrec((tie) => ({
  leaf: fc.oneof(
    fc.string(),
    fc.integer(),
    fc.double(),
    fc.boolean(),
    fc.constant(null),
    fc.constant(undefined),
    fc.date({ noInvalidDate: true })
  ),
  node: fc.oneof(
    { depthSize: "small" },
    tie("leaf"),
    fc.array(tie("node"), { maxLength: 4 }),
    fc.dictionary(fc.string({ maxLength: 4 }), tie("node"), { maxKeys: 4 })
  ),
})).node;

test("a structured clone, with fresh Date instances, is equal", () => {
  fc.assert(
    fc.property(value, (input) => equalDeep(input, structuredClone(input))),
    { seed: SEED, numRuns: RUNS }
  );
});

test("equality is symmetric and agrees with a JSON-safe comparison", () => {
  fc.assert(
    fc.property(value, value, (left, right) => {
      const same = equalDeep(left, right);
      expect(equalDeep(right, left)).toBe(same);
      if (same) {
        expect(JSON.stringify(left)).toBe(JSON.stringify(right));
      }
    }),
    { seed: SEED, numRuns: RUNS }
  );
});

test("Dates compare by time, and never equal a plain object", () => {
  expect(equalDeep(new Date(1), new Date(1))).toBe(true);
  expect(equalDeep(new Date(1), new Date(2))).toBe(false);
  expect(equalDeep(new Date(1), {})).toBe(false);
  expect(equalDeep({ a: undefined }, { b: undefined })).toBe(false);
});
