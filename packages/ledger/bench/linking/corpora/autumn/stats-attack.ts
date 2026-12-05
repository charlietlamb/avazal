import {
  integerPoint,
  type Range,
  type Relation,
  type Term,
  Undecided,
} from "./integer";
import type { Slices } from "./release";
import type { ExportRow } from "./row";
import { REFERENCE } from "./stats";
import { random } from "./test-fixtures";

const SMALL = 5;
const HALF_STEP = 2;
const CAP = 10_000_000;
const FLOOR = 1000;
const UNBOUNDED = Number.POSITIVE_INFINITY;

const ROOT = 0;
const ROLES = [
  ["threads", ROOT, ROOT],
  ["replyLatency.under-10m", Number.NEGATIVE_INFINITY, 599],
  ["replyLatency.10m-1h", 600, 3599],
  ["replyLatency.1h-1d", 3600, 86_399],
  ["replyLatency.over-1d", 86_400, UNBOUNDED],
] as const;
const LENGTHS = [
  ["lengthChars.1-20", 0, 20],
  ["lengthChars.21-200", 21, 200],
  ["lengthChars.201+", 201, UNBOUNDED],
] as const;
const REFERENCES = ["withReference", "withoutReference"] as const;
const BANDS = [0, 1, 5, 20, 101] as const;

export interface Cell {
  readonly length: number;
  readonly reference: number;
  readonly role: number;
}
type Keep = (cell: Cell) => boolean;

const atom = ({ role, length, reference }: Cell) =>
  `atom.${role}.${length}.${reference}`;
const ATOMS: readonly Cell[] = ROLES.flatMap((_, role) =>
  LENGTHS.flatMap((__, length) =>
    REFERENCES.map((___, reference) => ({ role, length, reference }))
  )
);

const within = (value: number, low: number, high: number) =>
  value >= low && value <= high;

const cellsOf = (rows: readonly ExportRow[]) => {
  const seconds = (ts: string) => Math.floor(Number.parseFloat(ts));
  const truth = new Map(ATOMS.map((each) => [each, 0]));
  for (const row of rows) {
    const role =
      row.thread_ts === null
        ? ROOT
        : ROLES.findIndex(
            ([, low, high], at) =>
              at !== ROOT &&
              within(
                seconds(row.ts) - seconds(row.thread_ts ?? row.ts),
                low,
                high
              )
          );
    const length = LENGTHS.findIndex(([, low, high]) =>
      within(row.text.length, low, high)
    );
    const reference = REFERENCE.test(row.text) ? 0 : 1;
    const each = ATOMS.find(
      (cell) =>
        cell.role === role &&
        cell.length === length &&
        cell.reference === reference
    );
    if (each === undefined) {
      throw new Error("a row falls outside the attacker's table");
    }
    truth.set(each, (truth.get(each) ?? 0) + 1);
  }
  return truth;
};

const sumOf = (name: string, keep: Keep): Relation => ({
  atMost: false,
  terms: [
    [name, -1],
    ...ATOMS.filter(keep).map((cell): Term => [atom(cell), 1]),
  ],
});

const PUBLISHED: readonly (readonly [string, Keep])[] = [
  ["messages", () => true],
  ["replies", ({ role }) => role !== ROOT],
  ...ROLES.map(
    ([name], at) => [name, ({ role }: Cell) => role === at] as const
  ),
  ...LENGTHS.map(
    ([name], at) => [name, ({ length }: Cell) => length === at] as const
  ),
  ["withReference", ({ reference }) => reference === 0],
];
const HIDDEN: readonly (readonly [string, Keep])[] = [
  ["withoutReference", ({ reference }) => reference === 1],
];

const relationsOf = (band: number): Relation[] => {
  const high = BANDS[BANDS.indexOf(band as (typeof BANDS)[number]) + 1] ?? 101;
  return [
    ...[...PUBLISHED, ...HIDDEN].map(([name, keep]) => sumOf(name, keep)),
    {
      atMost: true,
      terms: [
        ["messages", band],
        ["drops", band - 100],
      ],
    },
    {
      atMost: true,
      terms: [
        ["drops", 100 - high],
        ["messages", -high],
        ["one", 1],
      ],
    },
  ];
};

const shownIn = (file: unknown, prefix = ""): [string, number][] =>
  typeof file === "object" && file !== null
    ? Object.entries(file).flatMap(([key, value]) =>
        typeof value === "number"
          ? [[`${prefix}${key}`, value] as [string, number]]
          : shownIn(value, `${prefix}${key}.`)
      )
    : [];

const subsets = (size: number): number[][] =>
  size === 0
    ? []
    : subsets(size - 1)
        .flatMap((set) => [set, [...set, size - 1]])
        .concat([[size - 1]]);

const queries = () =>
  subsets(ROLES.length).flatMap((roles) =>
    subsets(LENGTHS.length).flatMap((lengths) =>
      subsets(REFERENCES.length).map((references) => ({
        name: `${roles.join("")}/${lengths.join("")}/${references.join("")}`,
        cells: ATOMS.filter(
          (cell) =>
            roles.includes(cell.role) &&
            lengths.includes(cell.length) &&
            references.includes(cell.reference)
        ),
      }))
    )
  );

const ANY_SETS = 300;
const ANY_SEED = 48_271;

const anySets = () => {
  const next = random(ANY_SEED);
  return Array.from({ length: ANY_SETS }, (_, index) => {
    const picked = new Set<number>();
    while (picked.size < 2 + (index % 6)) {
      picked.add(Math.floor(next() * ATOMS.length));
    }
    return [...picked].flatMap((at) => ATOMS.slice(at, at + 1));
  });
};

type Target = readonly Cell[] | "drops";
export type Truth = readonly (readonly [Cell, number])[];

interface AttackOptions {
  readonly capOnRead?: boolean;
  readonly exact?: readonly string[];
}

export const cellOf = (role: number, length: number, reference: number) => {
  const found = ATOMS.find(
    (cell) =>
      cell.role === role &&
      cell.length === length &&
      cell.reference === reference
  );
  if (found === undefined) {
    throw new Error("no such cell");
  }
  return found;
};

export const attack = (
  file: string,
  rows: readonly ExportRow[],
  slices: Slices,
  options: AttackOptions = {}
) =>
  attackTruth(
    file,
    [...cellsOf(rows)],
    slices.roots.dropped + slices.replies.dropped + slices.replies.orphaned,
    options
  );

export const attackTruth = (
  file: string,
  counts: Truth,
  drops: number,
  { capOnRead = false, exact = [] }: AttackOptions = {}
) => {
  const shown = new Map(shownIn(JSON.parse(file)));
  const band = shown.get("dropsAtLeastPercent") ?? Number.NaN;
  shown.delete("dropsAtLeastPercent");
  shown.delete("schemaVersion");
  const truth = new Map(counts);
  const box = new Map<string, Range>([
    ["one", [1, 1]],
    ["drops", [0, UNBOUNDED]],
    ...HIDDEN.map(([name]): [string, Range] => [name, [SMALL, UNBOUNDED]]),
  ]);
  for (const [name, value] of shown) {
    if (!PUBLISHED.some(([published]) => published === name)) {
      throw new Error(`the attacker has no quantity for ${name}`);
    }
    const floor = name === "messages" ? FLOOR : SMALL;
    const ceiling = name === "messages" ? CAP : UNBOUNDED;
    box.set(
      name,
      exact.includes(name)
        ? [value, value]
        : [
            Math.max(floor, value - HALF_STEP),
            Math.min(ceiling, value + HALF_STEP),
          ]
    );
  }
  const relations: Relation[] = [
    ...relationsOf(band),
    ...(capOnRead
      ? [
          {
            atMost: true,
            terms: [
              ["messages", 1],
              ["drops", 1],
              ["one", -CAP],
            ] as Term[],
          },
        ]
      : []),
  ];
  const point = new Map<string, number>([
    ["one", 1],
    ["drops", drops],
    ...ATOMS.map((cell): [string, number] => [
      atom(cell),
      truth.get(cell) ?? 0,
    ]),
    ...[...PUBLISHED, ...HIDDEN].map(([name, keep]): [string, number] => [
      name,
      ATOMS.filter(keep).reduce(
        (total, cell) => total + (truth.get(cell) ?? 0),
        0
      ),
    ]),
  ]);
  const consistent =
    [...box].every(([name, [low, high]]) =>
      within(point.get(name) ?? Number.NaN, low, high)
    ) &&
    relations.every(({ atMost, terms }) => {
      const value = terms.reduce(
        (total, [name, weight]) =>
          total + weight * (point.get(name) ?? Number.NaN),
        0
      );
      return atMost ? value <= 0 : value === 0;
    });
  if (!consistent) {
    throw new Error("the file contradicts the export");
  }
  let unfinished = 0;
  const feasible = (target: Target, range: Range) => {
    try {
      return target === "drops"
        ? integerPoint(relations, new Map(box).set("drops", range)) !==
            undefined
        : integerPoint(
            [...relations, sumOf("query", (cell) => target.includes(cell))],
            new Map(box).set("query", range)
          ) !== undefined;
    } catch (error) {
      if (error instanceof Undecided) {
        unfinished++;
        return false;
      }
      throw error;
    }
  };
  const countIn = (cells: readonly Cell[]) =>
    cells.reduce((total, cell) => total + (truth.get(cell) ?? 0), 0);
  const all = [
    ...queries().map(({ name, cells }) => ({
      name,
      target: cells as Target,
      value: countIn(cells),
    })),
    ...anySets().map((cells, index) => ({
      name: `any.${index}`,
      target: cells as Target,
      value: countIn(cells),
    })),
    { name: "drops", target: "drops" as Target, value: drops },
  ];
  const small = all.filter(({ value }) => value < SMALL);
  const zeroRuledOut = small.filter(
    ({ target, value }) => value > 0 && !feasible(target, [0, 0])
  );
  const disclosed = small.filter(
    ({ target }) => !feasible(target, [SMALL, UNBOUNDED])
  );
  return {
    checked: all.length,
    small: small.length,
    unfinished,
    zeroRuledOut: zeroRuledOut.map(({ name }) => name),
    disclosed: disclosed.map(({ name }) => name),
  };
};
