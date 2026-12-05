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

const ROLES = [
  ["repliesPerThread.0", 0, 0],
  ["repliesPerThread.1", 1, 1],
  ["repliesPerThread.2-4", 2, 4],
  ["repliesPerThread.5+", 5, CAP],
  ["replyLatency.under-10m", Number.NEGATIVE_INFINITY, 599],
  ["replyLatency.10m-1h", 600, 3599],
  ["replyLatency.1h-1d", 3600, 86_399],
  ["replyLatency.over-1d", 86_400, Number.POSITIVE_INFINITY],
] as const;
const ROOT_ROLES = [0, 1, 2, 3];
const REPLY_ROLES = [4, 5, 6, 7];
const LENGTHS = [
  ["lengthChars.1-20", 0, 20],
  ["lengthChars.21-200", 21, 200],
  ["lengthChars.201+", 201, Number.POSITIVE_INFINITY],
] as const;
const REFERENCES = ["withReference", "withoutReference"] as const;
const BANDS = [0, 1, 5, 20, 101] as const;

const atom = (role: number, length: number, reference: number) =>
  `atom.${role}.${length}.${reference}`;
const ATOMS = ROLES.flatMap((_, role) =>
  LENGTHS.flatMap((__, length) =>
    REFERENCES.map((___, reference) => ({ role, length, reference }))
  )
);

const within = (value: number, low: number, high: number) =>
  value >= low && value <= high;

const cellsOf = (rows: readonly ExportRow[]) => {
  const sizes = new Map<string, number>();
  for (const row of rows) {
    const key = `${row.channel}/${row.thread_ts ?? row.ts}`;
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  const seconds = (ts: string) => Math.floor(Number.parseFloat(ts));
  const truth = new Map(ATOMS.map((each) => [each, 0]));
  for (const row of rows) {
    const role =
      row.thread_ts === null
        ? ROLES.findIndex(
            ([, low, high], at) =>
              at < 4 &&
              within(
                (sizes.get(`${row.channel}/${row.ts}`) ?? 1) - 1,
                low,
                high
              )
          )
        : ROLES.findIndex(
            ([, low, high], at) =>
              at >= 4 &&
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
  const replyCounts = [...sizes.values()].map((size) => size - 1);
  const subBins = {
    "excess.2-4": replyCounts
      .filter((count) => within(count, 2, 4))
      .reduce((total, count) => total + count - 2, 0),
    "threads.3-4": replyCounts.filter((count) => within(count, 3, 4)).length,
    "excess.5+": replyCounts
      .filter((count) => count >= 5)
      .reduce((total, count) => total + count - 5, 0),
    "threads.6+": replyCounts.filter((count) => count >= 6).length,
  };
  return { truth, subBins };
};

const sumOf = (
  name: string,
  keep: (cell: (typeof ATOMS)[number]) => boolean
): Relation => ({
  atMost: false,
  terms: [
    [name, -1],
    ...ATOMS.filter(keep).map(
      ({ role, length, reference }): Term => [atom(role, length, reference), 1]
    ),
  ],
});

const PUBLISHED: readonly [
  string,
  (cell: (typeof ATOMS)[number]) => boolean,
][] = [
  ["messages", () => true],
  ["threads", ({ role }) => ROOT_ROLES.includes(role)],
  ["replies", ({ role }) => REPLY_ROLES.includes(role)],
  ...ROLES.map(
    ([name], at): [string, (cell: (typeof ATOMS)[number]) => boolean] => [
      name,
      ({ role }) => role === at,
    ]
  ),
  ...LENGTHS.map(
    ([name], at): [string, (cell: (typeof ATOMS)[number]) => boolean] => [
      name,
      ({ length }) => length === at,
    ]
  ),
  ["withReference", ({ reference }) => reference === 0],
];

const relationsOf = (band: number, replies: number): Relation[] => {
  const low = band;
  const high = BANDS[BANDS.indexOf(band as (typeof BANDS)[number]) + 1] ?? 101;
  return [
    ...PUBLISHED.map(([name, keep]) => sumOf(name, keep)),
    {
      atMost: false,
      terms: [
        ["replies", -1],
        ["repliesPerThread.1", 1],
        ["repliesPerThread.2-4", 2],
        ["excess.2-4", 1],
        ["repliesPerThread.5+", 5],
        ["excess.5+", 1],
      ],
    },
    ...(
      [
        [
          ["excess.2-4", 1],
          ["repliesPerThread.2-4", -2],
        ],
        [
          ["threads.3-4", 1],
          ["excess.2-4", -1],
        ],
        [
          ["excess.2-4", 1],
          ["threads.3-4", -2],
        ],
        [
          ["threads.3-4", 1],
          ["repliesPerThread.2-4", -1],
        ],
        [
          ["threads.6+", 1],
          ["excess.5+", -1],
        ],
        [
          ["excess.5+", 1],
          ["threads.6+", -replies],
        ],
        [
          ["threads.6+", 1],
          ["repliesPerThread.5+", -1],
        ],
      ] satisfies Term[][]
    ).map((terms): Relation => ({ atMost: true, terms })),
    {
      atMost: true,
      terms: [
        ["messages", low],
        ["drops", low - 100],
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

const RELEASE_FLOORS = ["withoutReference", "threads.3-4", "threads.6+"];
const ANY_SETS = 300;
const ANY_SEED = 48_271;

const anySets = () => {
  const next = random(ANY_SEED);
  return Array.from({ length: ANY_SETS }, (_, index) => {
    const size = 2 + (index % 6);
    const picked = new Set<number>();
    while (picked.size < size) {
      picked.add(Math.floor(next() * ATOMS.length));
    }
    return [...picked].map((at) => ATOMS[at] as (typeof ATOMS)[number]);
  });
};

type Cell = (typeof ATOMS)[number];
type Target = readonly Cell[] | string;

export const attack = (
  file: string,
  rows: readonly ExportRow[],
  slices: Slices,
  {
    exact = [],
    released = true,
  }: { readonly exact?: readonly string[]; readonly released?: boolean } = {}
) => {
  const shown = new Map(shownIn(JSON.parse(file)));
  const band = shown.get("dropsAtLeastPercent") ?? Number.NaN;
  shown.delete("dropsAtLeastPercent");
  shown.delete("schemaVersion");
  const { truth, subBins } = cellsOf(rows);
  const box = new Map<string, Range>([
    ["one", [1, 1]],
    ["drops", [0, Number.POSITIVE_INFINITY]],
    ...(released ? RELEASE_FLOORS : []).map((name): [string, Range] => [
      name,
      [SMALL, Number.POSITIVE_INFINITY],
    ]),
  ]);
  for (const [name, value] of shown) {
    if (!PUBLISHED.some(([published]) => published === name)) {
      throw new Error(`the attacker has no quantity for ${name}`);
    }
    const floor = name === "messages" ? FLOOR : SMALL;
    box.set(
      name,
      exact.includes(name)
        ? [value, value]
        : [Math.max(floor, value - HALF_STEP), value + HALF_STEP]
    );
  }
  const relations = [
    ...relationsOf(band, box.get("replies")?.[1] ?? CAP),
    sumOf("withoutReference", ({ reference }) => reference === 1),
  ];
  let unfinished = 0;
  const point = new Map<string, number>([
    ["one", 1],
    [
      "drops",
      slices.roots.dropped + slices.replies.dropped + slices.replies.orphaned,
    ],
    ...Object.entries(subBins),
    ...ATOMS.map((cell): [string, number] => [
      atom(cell.role, cell.length, cell.reference),
      truth.get(cell) ?? 0,
    ]),
  ]);
  for (const [name, keep] of [
    ...PUBLISHED,
    [
      "withoutReference",
      ({ reference }: (typeof ATOMS)[number]) => reference === 1,
    ] as const,
  ]) {
    point.set(
      name,
      ATOMS.filter(keep).reduce(
        (total, cell) => total + (truth.get(cell) ?? 0),
        0
      )
    );
  }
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
  const feasible = (target: Target, range: Range) => {
    try {
      return typeof target === "string"
        ? integerPoint(relations, new Map(box).set(target, range)) !== undefined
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
  const all = [
    ...queries().map(({ name, cells }) => ({
      name,
      target: cells as Target,
      value: cells.reduce((total, cell) => total + (truth.get(cell) ?? 0), 0),
    })),
    ...anySets().map((cells, index) => ({
      name: `any.${index}`,
      target: cells as Target,
      value: cells.reduce((total, cell) => total + (truth.get(cell) ?? 0), 0),
    })),
    ...["drops", "threads.3-4", "threads.6+"].map((name) => ({
      name,
      target: name as Target,
      value: point.get(name) ?? 0,
    })),
  ];
  const small = all.filter(({ value }) => value < SMALL);
  const zeroRuledOut = small.filter(
    ({ target, value }) => value > 0 && !feasible(target, [0, 0])
  );
  const disclosed = small.filter(({ target, value }) =>
    value === 0
      ? !feasible(target, [1, Number.POSITIVE_INFINITY])
      : zeroRuledOut.some((each) => each.target === target) &&
        !feasible(target, [SMALL, Number.POSITIVE_INFINITY])
  );
  return {
    checked: all.length,
    small: small.length,
    unfinished,
    zeroRuledOut: zeroRuledOut.map(({ name }) => name),
    disclosed: disclosed.map(({ name }) => name),
  };
};
