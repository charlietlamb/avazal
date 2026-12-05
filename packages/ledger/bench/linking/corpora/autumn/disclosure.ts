import {
  type Box,
  integerPoint,
  type Range,
  type Relation,
  type Term,
  Undecided,
} from "./integer";

export const equal = (
  left: readonly string[],
  right: readonly string[]
): Relation => ({
  atMost: false,
  terms: [
    ...left.map((name): Term => [name, 1]),
    ...right.map((name): Term => [name, -1]),
  ],
});

export const sum = (total: string, parts: readonly string[]) =>
  equal([total], parts);

export const atMost = (
  left: readonly Term[],
  right: readonly Term[]
): Relation => ({
  atMost: true,
  terms: [
    ...left,
    ...right.map(([name, weight]): Term => [name, -weight]),
  ].filter(([, weight]) => weight !== 0),
});

export type Truth = Readonly<Record<string, number>>;
export type Cells = Readonly<Record<string, number | null>>;

export interface Rule {
  readonly base: number;
  readonly minCell: number;
}

export const NON_ZERO = "a small count is provably non-zero";

const UNBOUNDED: Range = [0, Number.POSITIVE_INFINITY];

const published = (value: number, { base, minCell }: Rule) =>
  value < minCell ? null : Math.round(value / base) * base;

const rangeShownBy = (shown: number, { base, minCell }: Rule): Range => [
  Math.max(minCell, shown - Math.floor(base / 2)),
  shown + Math.ceil(base / 2) - 1,
];

export const relationsHold = (truth: Truth, relations: readonly Relation[]) =>
  relations.every(({ atMost: bound, terms }) => {
    const value = terms.reduce(
      (total, [name, coefficient]) =>
        total + coefficient * (truth[name] ?? Number.NaN),
      0
    );
    return bound ? value <= 0 : value === 0;
  });

const isPrimary = (truth: Truth, name: string, minCell: number) =>
  (truth[name] ?? 0) < minCell;

export const sensitiveCells = (truth: Truth, cells: Cells, minCell: number) =>
  Object.keys(truth).filter((name) =>
    Object.hasOwn(cells, name)
      ? cells[name] === null
      : isPrimary(truth, name, minCell)
  );

const smallCells = (truth: Truth, cells: Cells, minCell: number) =>
  sensitiveCells(truth, cells, minCell).filter((name) =>
    isPrimary(truth, name, minCell)
  );

export const boundsOf = (truth: Truth, cells: Cells, rule: Rule): Box =>
  new Map(
    Object.entries(cells).flatMap(([name, shown]): [string, Range][] => {
      if (shown !== null) {
        return [[name, rangeShownBy(shown, rule)]];
      }
      return isPrimary(truth, name, rule.minCell)
        ? [[name, [0, rule.minCell - 1]]]
        : [];
    })
  );

const reachable = (relations: readonly Relation[], box: Box) => {
  try {
    return integerPoint(relations, box) !== undefined;
  } catch (error) {
    if (error instanceof Undecided) {
      return false;
    }
    throw error;
  }
};

const narrowed = (box: Box, name: string, [low, high]: Range): Box => {
  const [from, to] = box.get(name) ?? UNBOUNDED;
  return new Map(box).set(name, [Math.max(from, low), Math.min(to, high)]);
};

interface Problem {
  readonly cells: Cells;
  readonly relations: readonly Relation[];
  readonly rule: Rule;
  readonly truth: Truth;
}

const zeroReachable = ({ truth, cells, relations, rule }: Problem) =>
  reachable(
    relations,
    smallCells(truth, cells, rule.minCell).reduce(
      (box, name) => narrowed(box, name, [0, 0]),
      boundsOf(truth, cells, rule)
    )
  );

const pinned = (name: string, { truth, cells, relations, rule }: Problem) => {
  const box = boundsOf(truth, cells, rule);
  const value = truth[name] ?? 0;
  return !(
    reachable(relations, narrowed(box, name, [0, value - 1])) ||
    reachable(
      relations,
      narrowed(box, name, [value + 1, Number.POSITIVE_INFINITY])
    )
  );
};

function* leaksOf(problem: Problem) {
  const { truth, cells, relations, rule } = problem;
  if (!relationsHold(truth, relations)) {
    throw new Error("the declared relations do not hold for this input");
  }
  if (!zeroReachable(problem)) {
    yield NON_ZERO;
  }
  for (const name of sensitiveCells(truth, cells, rule.minCell)) {
    if (pinned(name, problem)) {
      yield name;
    }
  }
}

export const derivable = (
  truth: Truth,
  cells: Cells,
  relations: readonly Relation[],
  rule: Rule
) => [...leaksOf({ truth, cells, relations, rule })];

const fixes = (leak: string, problem: Problem) =>
  leak === NON_ZERO ? zeroReachable(problem) : !pinned(leak, problem);

const nextBlank = (leak: string, problem: Problem) => {
  const { cells, relations, rule, truth } = problem;
  const seeds =
    leak === NON_ZERO ? smallCells(truth, cells, rule.minCell) : [leak];
  const seen = new Set(seeds);
  let frontier = seeds;
  while (frontier.length > 0) {
    const members = [
      ...new Set(
        relations
          .filter(({ terms }) =>
            terms.some(([name]) => frontier.includes(name))
          )
          .flatMap(({ terms }) => terms.map(([name]) => name))
      ),
    ].filter((name) => !seen.has(name));
    const shown = members
      .filter((name) => typeof cells[name] === "number")
      .toSorted((a, b) => (cells[a] ?? 0) - (cells[b] ?? 0));
    const chosen =
      shown.find((name) =>
        fixes(leak, { ...problem, cells: { ...cells, [name]: null } })
      ) ?? shown[0];
    if (chosen !== undefined) {
      return chosen;
    }
    for (const name of members) {
      seen.add(name);
    }
    frontier = members;
  }
};

export const primaryCells = (
  truth: Truth,
  publishable: readonly string[],
  rule: Rule
): Cells =>
  Object.fromEntries(
    publishable.map((name) => [name, published(truth[name] ?? 0, rule)])
  );

export const suppress = (
  truth: Truth,
  start: Cells,
  relations: readonly Relation[],
  rule: Rule
): Cells | undefined => {
  const cells: Record<string, number | null> = { ...start };
  for (;;) {
    const problem = { truth, cells, relations, rule };
    const leak = leaksOf(problem).next().value;
    if (leak === undefined) {
      return cells;
    }
    const next = nextBlank(leak, problem);
    if (next === undefined) {
      return;
    }
    cells[next] = null;
  }
};
