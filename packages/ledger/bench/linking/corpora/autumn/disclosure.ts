export type Term = readonly [name: string, coefficient: number];

export interface Relation {
  readonly atMost: boolean;
  readonly terms: readonly Term[];
}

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

export const atMost = (weighted: readonly Term[], bound: string): Relation => ({
  atMost: true,
  terms: [...weighted.filter(([, weight]) => weight !== 0), [bound, -1]],
});

export type Truth = Readonly<Record<string, number>>;
export type Cells = Readonly<Record<string, number | null>>;

const EPS = 1e-7;
const MAX_PIVOTS = 10_000;

class Tableau {
  readonly cells: Float64Array;
  readonly rows: number;
  readonly width: number;

  constructor(rows: number, width: number) {
    this.rows = rows;
    this.width = width;
    this.cells = new Float64Array(rows * width);
  }

  get(row: number, column: number) {
    return this.cells[row * this.width + column] ?? 0;
  }

  set(row: number, column: number, value: number) {
    this.cells[row * this.width + column] = value;
  }

  rhs(row: number) {
    return this.get(row, this.width - 1);
  }

  pivot(row: number, column: number) {
    const factor = this.get(row, column);
    for (let at = 0; at < this.width; at++) {
      this.set(row, at, this.get(row, at) / factor);
    }
    for (let other = 0; other < this.rows; other++) {
      const scale = this.get(other, column);
      if (other !== row && Math.abs(scale) > EPS) {
        for (let at = 0; at < this.width; at++) {
          this.set(other, at, this.get(other, at) - scale * this.get(row, at));
        }
      }
    }
  }
}

const objectiveOf = (
  table: Tableau,
  basis: readonly number[],
  cost: readonly number[]
) =>
  basis.reduce(
    (total, column, row) => total + (cost[column] ?? 0) * table.rhs(row),
    0
  );

const enteringColumn = (
  table: Tableau,
  basis: readonly number[],
  cost: readonly number[],
  enterable: number
) => {
  for (let column = 0; column < enterable; column++) {
    let reduced = cost[column] ?? 0;
    for (let row = 0; row < table.rows; row++) {
      reduced -= (cost[basis[row] ?? 0] ?? 0) * table.get(row, column);
    }
    if (reduced > EPS) {
      return column;
    }
  }
  return -1;
};

const leavingRow = (
  table: Tableau,
  basis: readonly number[],
  enter: number
) => {
  let leave = -1;
  let best = Number.POSITIVE_INFINITY;
  for (let row = 0; row < table.rows; row++) {
    const coefficient = table.get(row, enter);
    if (coefficient > EPS) {
      const ratio = table.rhs(row) / coefficient;
      const tie =
        leave !== -1 &&
        Math.abs(ratio - best) <= EPS &&
        (basis[row] ?? 0) < (basis[leave] ?? 0);
      if (ratio < best - EPS || tie) {
        best = ratio;
        leave = row;
      }
    }
  }
  return leave;
};

const optimise = (
  table: Tableau,
  basis: number[],
  cost: readonly number[],
  enterable: number
) => {
  for (let step = 0; step < MAX_PIVOTS; step++) {
    const enter = enteringColumn(table, basis, cost, enterable);
    if (enter === -1) {
      return true;
    }
    const leave = leavingRow(table, basis, enter);
    if (leave === -1) {
      return false;
    }
    table.pivot(leave, enter);
    basis[leave] = enter;
  }
  throw new Error("disclosure check did not converge");
};

const tableauOf = (
  matrix: readonly (readonly number[])[],
  rhs: readonly number[],
  columns: number
) => {
  const rows = matrix.length;
  const table = new Tableau(rows, columns + rows + 1);
  for (let row = 0; row < rows; row++) {
    const sign = (rhs[row] ?? 0) < 0 ? -1 : 1;
    for (let column = 0; column < columns; column++) {
      table.set(row, column, sign * (matrix[row]?.[column] ?? 0));
    }
    table.set(row, columns + row, 1);
    table.set(row, table.width - 1, sign * (rhs[row] ?? 0));
  }
  return table;
};

const pivotOutArtificial = (
  table: Tableau,
  basis: number[],
  row: number,
  columns: number
) => {
  for (let column = 0; column < columns; column++) {
    if (Math.abs(table.get(row, column)) > EPS) {
      table.pivot(row, column);
      basis[row] = column;
      return;
    }
  }
};

const maximise = (
  matrix: readonly (readonly number[])[],
  rhs: readonly number[],
  objective: readonly number[]
) => {
  const columns = objective.length;
  const rows = matrix.length;
  const table = tableauOf(matrix, rhs, columns);
  const basis = Array.from({ length: rows }, (_, row) => columns + row);
  const artificial = [
    ...Array.from({ length: columns }, () => 0),
    ...Array.from({ length: rows }, () => -1),
  ];
  optimise(table, basis, artificial, columns + rows);
  if (objectiveOf(table, basis, artificial) < -EPS) {
    return;
  }
  for (let row = 0; row < rows; row++) {
    if ((basis[row] ?? 0) >= columns) {
      pivotOutArtificial(table, basis, row, columns);
    }
  }
  const cost = [...objective, ...Array.from({ length: rows }, () => 0)];
  return optimise(table, basis, cost, columns)
    ? objectiveOf(table, basis, cost)
    : Number.POSITIVE_INFINITY;
};

export type Range = readonly [low: number, high: number];

export interface Knowledge {
  readonly bounds: ReadonlyMap<string, Range>;
  readonly relations: readonly Relation[];
}

export interface Rule {
  readonly base: number;
  readonly minCell: number;
}

const published = (value: number, { base, minCell }: Rule) =>
  value < minCell ? null : Math.round(value / base) * base;

export const rangeShownBy = (shown: number, { base, minCell }: Rule): Range => [
  Math.max(minCell, shown - Math.floor(base / 2)),
  shown + Math.ceil(base / 2) - 1,
];

const UNBOUNDED: Range = [0, Number.POSITIVE_INFINITY];

const rangeOf = (target: string, { bounds, relations }: Knowledge): Range => {
  const names = [
    ...new Set(relations.flatMap(({ terms }) => terms.map(([name]) => name))),
  ];
  if (!names.includes(target)) {
    return bounds.get(target) ?? UNBOUNDED;
  }
  const inequalities = relations.filter((relation) => relation.atMost);
  const limits = names.flatMap((name) => {
    const [low, high] = bounds.get(name) ?? UNBOUNDED;
    return [
      ...(Number.isFinite(high) ? [[name, 1, high] as const] : []),
      ...(low > 0 ? [[name, -1, low] as const] : []),
    ];
  });
  const column = new Map(names.map((name, at) => [name, at]));
  const width = names.length + inequalities.length + limits.length;
  const matrix: number[][] = [];
  const rhs: number[] = [];
  for (const relation of relations) {
    const row = Array.from({ length: width }, () => 0);
    for (const [name, coefficient] of relation.terms) {
      const at = column.get(name) ?? 0;
      row[at] = (row[at] ?? 0) + coefficient;
    }
    if (relation.atMost) {
      row[names.length + inequalities.indexOf(relation)] = 1;
    }
    matrix.push(row);
    rhs.push(0);
  }
  limits.forEach(([name, slack, value], at) => {
    const row = Array.from({ length: width }, () => 0);
    row[column.get(name) ?? 0] = 1;
    row[names.length + inequalities.length + at] = slack;
    matrix.push(row);
    rhs.push(value);
  });
  const objective = Array.from({ length: width }, (_, at) =>
    at === column.get(target) ? 1 : 0
  );
  const high = maximise(matrix, rhs, objective);
  const low = maximise(
    matrix,
    rhs,
    objective.map((value) => -value)
  );
  if (high === undefined || low === undefined) {
    throw new Error("disclosure check found inconsistent relations");
  }
  return [-low, high];
};

const integersIn = ([low, high]: Range) =>
  Math.floor(high + EPS) - Math.ceil(low - EPS) + 1;

export const relationsHold = (truth: Truth, relations: readonly Relation[]) =>
  relations.every(({ atMost: bound, terms }) => {
    const value = terms.reduce(
      (total, [name, coefficient]) =>
        total + coefficient * (truth[name] ?? Number.NaN),
      0
    );
    return bound ? value <= EPS : Math.abs(value) <= EPS;
  });

const isPrimary = (truth: Truth, name: string, minCell: number) =>
  (truth[name] ?? 0) < minCell;

export const sensitiveCells = (truth: Truth, cells: Cells, minCell: number) =>
  Object.keys(truth).filter((name) =>
    Object.hasOwn(cells, name)
      ? cells[name] === null
      : isPrimary(truth, name, minCell)
  );

export const boundsOf = (
  truth: Truth,
  cells: Cells,
  rule: Rule
): ReadonlyMap<string, Range> =>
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

export const derivable = (
  truth: Truth,
  cells: Cells,
  relations: readonly Relation[],
  rule: Rule
) => {
  if (!relationsHold(truth, relations)) {
    throw new Error("the declared relations do not hold for this input");
  }
  const knowledge = { bounds: boundsOf(truth, cells, rule), relations };
  return sensitiveCells(truth, cells, rule.minCell).filter(
    (name) => integersIn(rangeOf(name, knowledge)) <= 1
  );
};

interface Problem {
  readonly cells: Cells;
  readonly relations: readonly Relation[];
  readonly rule: Rule;
  readonly truth: Truth;
}

const protects = (
  leak: string,
  candidate: string,
  { truth, cells, relations, rule }: Problem
) =>
  integersIn(
    rangeOf(leak, {
      bounds: boundsOf(truth, { ...cells, [candidate]: null }, rule),
      relations,
    })
  ) > 1;

const nextBlank = (leak: string, problem: Problem) => {
  const { cells, relations } = problem;
  const seen = new Set([leak]);
  let frontier = [leak];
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
    const published = members
      .filter((name) => typeof cells[name] === "number")
      .toSorted((a, b) => (cells[a] ?? 0) - (cells[b] ?? 0));
    const chosen =
      published.find((name) => protects(leak, name, problem)) ?? published[0];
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
    const [leak] = derivable(truth, cells, relations, rule);
    if (leak === undefined) {
      return cells;
    }
    const next = nextBlank(leak, { cells, relations, rule, truth });
    if (next === undefined) {
      return;
    }
    cells[next] = null;
  }
};
