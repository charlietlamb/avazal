import { expect, test } from "bun:test";
import {
  conformalThreshold,
  isotonic,
  platt,
  predictionSet,
} from "./calibration-fit";
import { fitCombiner } from "./combiner";

test("isotonic pools inversions and gives tied samples their full weight", () => {
  const calibrate = isotonic([
    { p: 0.9, label: true },
    { p: 0.1, label: true },
    { p: 0.2, label: false },
    { p: 0.2, label: false },
  ]);
  expect([calibrate(0.1), calibrate(0.2), calibrate(0.9)]).toEqual([
    1 / 3,
    1 / 3,
    1,
  ]);
});

test("Platt does not flip anti-informative scores", () => {
  const calibrate = platt([
    { p: 0.9, label: false },
    { p: 0.1, label: true },
  ]);
  expect(calibrate(0.1)).toBe(0.5);
  expect(calibrate(0.9)).toBe(0.5);
});

test("combiner learns to distinguish opposite checks at the same raw score", () => {
  const positive = [0.8, 0.1, 0.9];
  const negative = [0.8, 0.9, 0.1];
  const predict = fitCombiner([
    { p: 0.8, label: true, features: positive },
    { p: 0.8, label: false, features: negative },
  ]);
  expect(predict(positive)).toBeGreaterThan(0.8);
  expect(predict(negative)).toBeLessThan(0.2);
});

test("conformal uses organizations, retains ambiguous sets, and allows empty sets", () => {
  const oneOrg = new Map([
    ["org", Array.from({ length: 200 }, () => ({ p: 0.9, label: true }))],
  ]);
  expect(conformalThreshold(oneOrg)).toBe(1);
  expect(predictionSet(0.99, conformalThreshold(oneOrg))).toEqual([
    false,
    true,
  ]);
  const groups = new Map(
    Array.from({ length: 19 }, (_, i) => [
      String(i),
      [
        { p: 0.9, label: true },
        { p: i === 18 ? 0.25 : 0.1, label: false },
      ],
    ])
  );
  const q = conformalThreshold(groups);
  expect(q).toBe(0.25);
  expect(predictionSet(0.5, q)).toEqual([]);
  expect(predictionSet(0.8, q)).toEqual([true]);
  expect(predictionSet(0.2, q)).toEqual([false]);
});
