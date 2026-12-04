import { expect, test } from "bun:test";
import { middleLevels, suggestions } from "./route";

const scored = (
  level: "work" | "exact",
  confidence: number,
  target: string
) => ({
  candidate: { level, target },
  confidence,
  relation: "discusses",
});

test("routes a close work race independently of a clear exact link", () => {
  const rows = [
    scored("work", 0.94, "a"),
    scored("work", 0.88, "b"),
    scored("exact", 0.9, "x"),
  ];
  expect(middleLevels(rows)).toEqual(["work"]);
  expect(suggestions(rows)).toEqual([rows[2]]);
});

test("low and high scores do not escalate; exact may name multiple targets", () => {
  const rows = [
    scored("work", 0.3, "a"),
    scored("exact", 0.92, "x"),
    scored("exact", 0.89, "y"),
  ];
  expect(middleLevels(rows)).toEqual([]);
  expect(suggestions(rows)).toEqual(rows.slice(1));
});

test("a supplier omission is not treated as a valid link", () => {
  const invalid = { ...scored("exact", 0.99, "x"), relation: undefined };
  expect(suggestions([invalid])).toEqual([]);
  expect(middleLevels([invalid])).toEqual([]);
});
