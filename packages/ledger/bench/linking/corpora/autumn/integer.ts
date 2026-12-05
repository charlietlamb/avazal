export type Term = readonly [name: string, coefficient: number];

export interface Relation {
  readonly atMost: boolean;
  readonly terms: readonly Term[];
}

export type Range = readonly [low: number, high: number];
export type Box = ReadonlyMap<string, Range>;
export type Point = ReadonlyMap<string, number>;

const EPS = 1e-9;
const INFEASIBLE = 1e-7;
const INTEGRAL = 1e-6;
const MAX_PIVOTS = 20_000;
const NODE_LIMIT = 20_000;
const UNBOUNDED: Range = [0, Number.POSITIVE_INFINITY];

export class Undecided extends Error {}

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

const minimiseArtificials = (
  table: Tableau,
  basis: number[],
  columns: number
) => {
  const cost = Array.from({ length: columns + table.rows }, (_, at) =>
    at < columns ? 0 : -1
  );
  for (let step = 0; step < MAX_PIVOTS; step++) {
    const enter = enteringColumn(table, basis, cost, cost.length);
    if (enter === -1) {
      return basis.reduce(
        (total, column, row) => total + (cost[column] ?? 0) * table.rhs(row),
        0
      );
    }
    const leave = leavingRow(table, basis, enter);
    if (leave === -1) {
      throw new Undecided("the feasibility program is unbounded");
    }
    table.pivot(leave, enter);
    basis[leave] = enter;
  }
  throw new Undecided("the feasibility program did not converge");
};

const vertexOf = (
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
  const basis = Array.from({ length: rows }, (_, row) => columns + row);
  if (minimiseArtificials(table, basis, columns) < -INFEASIBLE) {
    return;
  }
  const vertex = new Float64Array(columns);
  basis.forEach((column, row) => {
    if (column < columns) {
      vertex[column] = table.rhs(row);
    }
  });
  return vertex;
};

const relaxation = (
  names: readonly string[],
  relations: readonly Relation[],
  ranges: readonly Range[]
) => {
  if (ranges.some(([low, high]) => high < low)) {
    return;
  }
  const index = new Map(names.map((name, at) => [name, at]));
  const lows = ranges.map(([low]) => low);
  const uppers = ranges.flatMap(([low, high], at) =>
    Number.isFinite(high) ? [[at, high - low] as const] : []
  );
  const columns =
    names.length +
    relations.filter(({ atMost }) => atMost).length +
    uppers.length;
  const matrix: number[][] = [];
  const rhs: number[] = [];
  let slack = names.length;
  for (const { atMost, terms } of relations) {
    const row = Array.from({ length: columns }, () => 0);
    let shift = 0;
    for (const [name, coefficient] of terms) {
      const at = index.get(name) ?? 0;
      row[at] = (row[at] ?? 0) + coefficient;
      shift += coefficient * (lows[at] ?? 0);
    }
    if (atMost) {
      row[slack++] = 1;
    }
    matrix.push(row);
    rhs.push(-shift);
  }
  for (const [at, width] of uppers) {
    const row = Array.from({ length: columns }, () => 0);
    row[at] = 1;
    row[slack++] = 1;
    matrix.push(row);
    rhs.push(width);
  }
  const vertex = vertexOf(matrix, rhs, columns);
  return vertex && names.map((_, at) => (vertex[at] ?? 0) + (lows[at] ?? 0));
};

const fractionalAt = (values: readonly number[]) => {
  let worst = -1;
  let gap = INTEGRAL;
  values.forEach((value, at) => {
    const off = Math.abs(value - Math.round(value));
    if (off > gap) {
      gap = off;
      worst = at;
    }
  });
  return worst;
};

const satisfies = (point: Point, relations: readonly Relation[], box: Box) =>
  [...box].every(([name, [low, high]]) => {
    const value = point.get(name) ?? Number.NaN;
    return value >= low && value <= high;
  }) &&
  relations.every(({ atMost, terms }) => {
    const value = terms.reduce(
      (total, [name, coefficient]) =>
        total + coefficient * (point.get(name) ?? Number.NaN),
      0
    );
    return atMost ? value <= 0 : value === 0;
  });

const replaced = (ranges: readonly Range[], at: number, range: Range) =>
  ranges.map((each, index) => (index === at ? range : each));

export const integerPoint = (
  relations: readonly Relation[],
  box: Box
): Point | undefined => {
  const names = [
    ...new Set([
      ...box.keys(),
      ...relations.flatMap(({ terms }) => terms.map(([name]) => name)),
    ]),
  ];
  const full = new Map(names.map((name) => [name, box.get(name) ?? UNBOUNDED]));
  const stack = [names.map((name) => full.get(name) ?? UNBOUNDED)];
  for (let nodes = 0; ; nodes++) {
    const ranges = stack.pop();
    if (ranges === undefined) {
      return;
    }
    if (nodes >= NODE_LIMIT) {
      throw new Undecided("the integer search hit its node limit");
    }
    const values = relaxation(names, relations, ranges);
    if (values !== undefined) {
      const at = fractionalAt(values);
      if (at === -1) {
        const point = new Map(
          names.map((name, index) => [name, Math.round(values[index] ?? 0)])
        );
        if (satisfies(point, relations, full)) {
          return point;
        }
      } else {
        const value = values[at] ?? 0;
        const [low, high] = ranges[at] ?? UNBOUNDED;
        stack.push(
          replaced(ranges, at, [Math.ceil(value), high]),
          replaced(ranges, at, [low, Math.floor(value)])
        );
      }
    }
  }
};
