import { describe, expect, test } from "bun:test";
import {
  type Cells,
  derivable,
  primaryCells,
  type Relation,
  type Rule,
  rangeShownBy,
  sum,
  suppress,
  type Truth,
} from "./disclosure";
import { random, solvable } from "./test-fixtures";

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

const feasibleValues = (truth: Truth, cells: Cells, rule: Rule) => {
  const interior = Array.from({ length: ROWS * COLUMNS }, (_, at) =>
    cell(Math.floor(at / COLUMNS), at % COLUMNS)
  );
  const rangeOfCell = (name: string): readonly [number, number] => {
    const shown = cells[name];
    if (typeof shown === "number") {
      return rangeShownBy(shown, rule);
    }
    return (truth[name] ?? 0) < MIN
      ? [0, MIN - 1]
      : [0, Number.POSITIVE_INFINITY];
  };
  const most = (name: string) => rangeOfCell(name)[1];
  const domain = (name: string) => {
    const [row, column] = name.slice(1);
    const [low, high] = rangeOfCell(name);
    const top = Math.min(
      high,
      most(`r${row}`),
      most(`k${column}`),
      most("all"),
      (truth.all ?? 0) + MIN
    );
    return Array.from({ length: top - low + 1 }, (_, at) => low + at);
  };
  const fits = (name: string, value: number) => {
    const [low, high] = rangeOfCell(name);
    return value >= low && value <= high;
  };
  const seen = new Map(blanks(cells).map((name) => [name, new Set<number>()]));
  const visit = (at: number, values: number[]) => {
    const last = at - 1;
    if (last >= 0) {
      const row = Math.floor(last / COLUMNS);
      const column = last % COLUMNS;
      const partial = values
        .slice(row * COLUMNS, at)
        .reduce((a, b) => a + b, 0);
      if (partial > most(`r${row}`)) {
        return;
      }
      if (
        row === ROWS - 1 &&
        !fits(`k${column}`, (values[column] ?? 0) + (values[last] ?? 0))
      ) {
        return;
      }
    }
    if (at > 0 && at % COLUMNS === 0) {
      const row = at / COLUMNS - 1;
      const total = values.slice(row * COLUMNS, at).reduce((a, b) => a + b, 0);
      if (!fits(`r${row}`, total)) {
        return;
      }
    }
    if (at === interior.length) {
      const candidate = tableOf(values);
      const consistent = Object.entries(candidate).every(([name, value]) =>
        fits(name, value)
      );
      if (consistent) {
        for (const [name, set] of seen) {
          set.add(candidate[name] ?? -1);
        }
      }
      return;
    }
    for (const value of domain(interior[at] ?? "")) {
      values.push(value);
      visit(at + 1, values);
      values.pop();
    }
  };
  visit(0, []);
  return seen;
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
        const truth = tableOf(values);
        const cells = protectedBy(truth, tableRelations, rule);
        for (const [name, set] of feasibleValues(truth, cells, rule)) {
          expect({ name, values: set.size > 1 }).toEqual({
            name,
            values: true,
          });
        }
      }
    }, 60_000);
  }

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
