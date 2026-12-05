import { describe, expect, test } from "bun:test";
import {
  type Cells,
  derivable,
  NON_ZERO,
  primaryCells,
  type Rule,
  sum,
  suppress,
  type Truth,
} from "./disclosure";
import type { Relation } from "./integer";
import { integerAttack, random, solvable } from "./test-fixtures";

const MIN = 5;
const RULE = { base: 1, minCell: MIN };
const ROUNDED = { base: 5, minCell: MIN };

const blanks = (cells: Cells) =>
  Object.entries(cells).flatMap(([name, value]) =>
    value === null ? [name] : []
  );

const protectedBy = (
  truth: Truth,
  relations: readonly Relation[],
  rule: Rule = RULE
) => {
  const cells = suppress(
    truth,
    primaryCells(truth, Object.keys(truth), rule),
    relations,
    rule
  );
  if (cells === undefined) {
    throw new Error("expected these cells to be protectable");
  }
  expect(derivable(truth, cells, relations, rule)).toEqual([]);
  expect(solvable(truth, cells, relations, rule)).toEqual([]);
  expect(integerAttack(truth, cells, relations, rule)).toEqual({
    nonZero: false,
    pinned: [],
  });
  return cells;
};

const ROWS = 2;
const COLUMNS = 3;
const cell = (row: number, column: number) => `c${row}${column}`;
const tableRelations = [
  ...Array.from({ length: ROWS }, (_, row) =>
    sum(
      `r${row}`,
      Array.from({ length: COLUMNS }, (_, column) => cell(row, column))
    )
  ),
  ...Array.from({ length: COLUMNS }, (_, column) =>
    sum(
      `k${column}`,
      Array.from({ length: ROWS }, (_, row) => cell(row, column))
    )
  ),
  sum(
    "all",
    Array.from({ length: ROWS }, (_, row) => `r${row}`)
  ),
];

const tableOf = (values: readonly number[]) => {
  const truth: Record<string, number> = {};
  values.forEach((value, at) => {
    truth[cell(Math.floor(at / COLUMNS), at % COLUMNS)] = value;
  });
  for (let row = 0; row < ROWS; row++) {
    truth[`r${row}`] = Array.from(
      { length: COLUMNS },
      (_, column) => truth[cell(row, column)] ?? 0
    ).reduce((a, b) => a + b, 0);
  }
  for (let column = 0; column < COLUMNS; column++) {
    truth[`k${column}`] = Array.from(
      { length: ROWS },
      (_, row) => truth[cell(row, column)] ?? 0
    ).reduce((a, b) => a + b, 0);
  }
  truth.all = values.reduce((a, b) => a + b, 0);
  return truth;
};

describe("complementary suppression", () => {
  test("one small cell in a group forces a second blank", () => {
    const truth = { total: 30, a: 12, b: 15, c: 3 };
    const cells = protectedBy(truth, [sum("total", ["a", "b", "c"])]);
    expect(cells.c).toBeNull();
    expect(blanks(cells).length).toBeGreaterThanOrEqual(2);
  });

  test("two small cells that fill a published total blank the total", () => {
    const truth = { total: 8, a: 4, b: 4 };
    const relations = [sum("total", ["a", "b"])];
    const primary = { total: 8, a: null, b: null };
    expect(solvable(truth, primary, relations, RULE)).toEqual(["a", "b"]);
    expect(protectedBy(truth, relations)).toEqual({
      total: null,
      a: null,
      b: null,
    });
  });

  test("a count whose complement is under five is blanked", () => {
    const truth = { messages: 40, carrying: 38, missing: 2 };
    const cells = suppress(
      truth,
      primaryCells(truth, ["messages", "carrying"], RULE),
      [sum("messages", ["carrying", "missing"])],
      RULE
    );
    expect(cells).toEqual({ messages: 40, carrying: null });
  });

  test("a weighted bound alone can pin a small cell", () => {
    const relations: Relation[] = [
      {
        atMost: true,
        terms: [
          ["big", 10],
          ["replies", -1],
        ],
      },
    ];
    const truth = { big: 0, replies: 9 };
    expect(
      derivable(truth, { big: null, replies: 9 }, relations, RULE)
    ).toEqual(["big"]);
    expect(protectedBy(truth, relations)).toEqual({ big: null, replies: null });
  });

  for (const [label, rule] of [
    ["exact", RULE],
    ["rounded to 5", ROUNDED],
  ] as const) {
    test(`random 2x3 tables, ${label}: no blank has a single feasible integer value`, () => {
      const next = random(1300);
      for (let round = 0; round < 40; round++) {
        const values = Array.from({ length: ROWS * COLUMNS }, () =>
          next() < 0.5 ? Math.floor(next() * MIN) : MIN + Math.floor(next() * 4)
        );
        protectedBy(tableOf(values), tableRelations, rule);
      }
    }, 60_000);
  }

  test("Sol's integer case: 4x + 6y = z with z shown as 5 pins x and y", () => {
    const relations: Relation[] = [
      {
        atMost: false,
        terms: [
          ["x", 4],
          ["y", 6],
          ["z", -1],
        ],
      },
    ];
    const truth = { x: 0, y: 1, z: 6 };
    const cells = { x: null, y: null, z: 5 };
    expect(integerAttack(truth, cells, relations, ROUNDED).pinned).toEqual([
      "x",
      "y",
    ]);
    expect(derivable(truth, cells, relations, ROUNDED)).toEqual([
      NON_ZERO,
      "x",
      "y",
    ]);
    expect(protectedBy(truth, relations, ROUNDED).z).toBeNull();
  });

  test("published totals that rule out every small cell being zero are a leak", () => {
    const relations = [sum("messages", ["public", "private", "shared"])];
    const truth = { messages: 1024, public: 1021, private: 3, shared: 0 };
    const cells = { messages: 1025, public: 1020, private: null, shared: null };
    expect(integerAttack(truth, cells, relations, ROUNDED)).toEqual({
      nonZero: true,
      pinned: [],
    });
    expect(derivable(truth, cells, relations, ROUNDED)).toEqual([NON_ZERO]);
    const safe = protectedBy(truth, relations, ROUNDED);
    expect([safe.messages, safe.public]).toContain(null);
    const allPublic = { messages: 1024, public: 1024, private: 0, shared: 0 };
    expect(protectedBy(allPublic, relations, ROUNDED)).toEqual({
      messages: 1025,
      public: 1025,
      private: null,
      shared: null,
    });
  });

  test("rounding hides a single small cell behind a published total", () => {
    const truth = { total: 9, a: 8, b: 1 };
    const relations = [sum("total", ["a", "b"])];
    const exact = { total: 9, a: 8, b: null };
    expect(solvable(truth, exact, relations, RULE)).toEqual(["b"]);
    expect(
      solvable(truth, { total: 10, a: 10, b: null }, relations, ROUNDED)
    ).toEqual([]);
  });
});
