import { expect } from "bun:test";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  boundsOf,
  type Cells,
  type Rule,
  sensitiveCells,
  type Truth,
} from "./disclosure";
import type { Range, Relation } from "./integer";
import { type ExportRow, encodeLine } from "./row";
import type { SourceMessage } from "./rows";
import { makeScrubber, type Person } from "./scrub";
import { makeReleaseCheck, type Sensitive } from "./verify";

export const PEOPLE: readonly Person[] = [
  { id: "U01DANA0001", kind: "person", names: ["Dana Whitfield", "dana"] },
  { id: "U01ROB00002", kind: "person", names: ["Rob Ortiz", null] },
  { id: "U01TOM00003", kind: "person", names: ["Tom Reyes", "Tom | Autumn"] },
  { id: "U01WILL0004", kind: "person", names: ["Will Park", null] },
  { id: "U01JO000005", kind: "person", names: ["Jo", null] },
  { id: "B01GITHUB06", kind: "bot", names: ["GitHub", "github"] },
  { id: "B01LINEAR07", kind: "app", names: ["Linear", null] },
];
export const COMPANIES = [
  "Autumn",
  "Acme Inc",
  "globex.io",
  "Avazal Inc",
  null,
];
export const CHANNELS = [
  { id: "C01ENG00001", name: "eng", shared: false },
  { id: "C01CUST0002", name: "cust-initech", shared: false },
  { id: "C01BILL0003", name: "billing-alerts", shared: false },
];

export const sensitive: Sensitive = {
  channels: CHANNELS.map(({ name }) => name),
  people: PEOPLE.filter(({ kind }) => kind === "person").flatMap(
    ({ names }) => names
  ),
  places: COMPANIES,
  stamps: new Set(["1733356800.000100"]),
};
export const releaseCheck = makeReleaseCheck(sensitive);

export const scrubber = (salt = "fixture-salt", people = PEOPLE) =>
  makeScrubber({ salt, people, companies: COMPANIES, channels: CHANNELS });

export const clean = (text: string) => {
  const out = scrubber().scrub(text);
  expect(releaseCheck(out)).toEqual([]);
  return out;
};

export const scrubbed = (text: string, leaked: readonly string[]) => {
  const out = scrubber().scrub(text);
  for (const each of leaked) {
    expect(out).not.toContain(each);
  }
  return out;
};

export const secretDropped = (text: string, leaked: readonly string[]) => {
  expect(releaseCheck(text)).toContain("secret-context");
  const out = scrubbed(text, leaked);
  expect(releaseCheck(out)).toContain("secret-context");
  return out;
};

export const expectGone = (text: string, leaked: readonly string[]) => {
  const out = clean(text);
  for (const each of leaked) {
    expect(out).not.toContain(each);
  }
  return out;
};

export const section = (...inlines: Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});
export const text = (value: string) => section({ _tag: "Text", text: value });

export const message = (
  externalId: string,
  content: RichText,
  overrides: Partial<SourceMessage> = {}
): SourceMessage => ({
  conversationId: "conv-eng",
  externalId,
  threadRootId: null,
  authorExternalId: "U01DANA0001",
  appExternalId: null,
  content,
  ...overrides,
});

export const row = (
  value: string,
  overrides: Partial<ExportRow> = {}
): ExportRow => ({
  ts: "1600000000.000001",
  thread_ts: null,
  channel: scrubber().channelOf("C01ENG00001"),
  author: scrubber().pseudonymOf("U01DANA0001"),
  text: value,
  ...overrides,
});

type Ranges = Map<string, Range>;

const PROPAGATION_ROUNDS = 500;

const tightened = (
  relation: Relation,
  at: number,
  ranges: ReadonlyMap<string, Range>
): Range => {
  let restLow = 0;
  let restHigh = 0;
  relation.terms.forEach(([other, weight], index) => {
    if (index !== at) {
      const [low, high] = ranges.get(other) ?? [0, Number.POSITIVE_INFINITY];
      const ends = [weight * low, weight * high];
      restLow += Math.min(...ends);
      restHigh += Math.max(...ends);
    }
  });
  const coefficient = relation.terms[at]?.[1] ?? 1;
  const least = relation.atMost ? Number.NEGATIVE_INFINITY : -restHigh;
  const most = -restLow;
  return coefficient > 0
    ? [least / coefficient, most / coefficient]
    : [most / coefficient, least / coefficient];
};

const propagate = (relations: readonly Relation[], start: Ranges) => {
  const ranges: Ranges = new Map(start);
  for (let changed = true, round = 0; changed; round++) {
    if (round > PROPAGATION_ROUNDS) {
      return ranges;
    }
    changed = false;
    for (const relation of relations) {
      for (const [at, [name]] of relation.terms.entries()) {
        const [low, high] = ranges.get(name) ?? [0, Number.POSITIVE_INFINITY];
        const [from, to] = tightened(relation, at, ranges);
        const next: Range = [
          Math.max(low, Math.ceil(from - 1e-9)),
          Math.min(high, Math.floor(to + 1e-9)),
        ];
        if (next[1] < next[0]) {
          return;
        }
        if (next[0] !== low || next[1] !== high) {
          ranges.set(name, next);
          changed = true;
        }
      }
    }
  }
  return ranges;
};

const MODULUS = 2_147_483_647;

export const random = (seed: number) => {
  let state = seed % MODULUS || 1;
  return () => {
    state = (state * 48_271) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
};

export const solvable = (
  truth: Truth,
  cells: Cells,
  relations: readonly Relation[],
  rule: Rule
) => {
  const ranges = propagate(relations, new Map(boundsOf(truth, cells, rule)));
  return sensitiveCells(truth, cells, rule.minCell).filter((name) => {
    const [low, high] = ranges?.get(name) ?? [0, Number.POSITIVE_INFINITY];
    return high <= low;
  });
};

const SEARCH_LIMIT = 200_000;

function* around(start: number, [low, high]: Range) {
  for (let step = 0; start - step >= low || start + step <= high; step++) {
    for (const value of step === 0 ? [start] : [start - step, start + step]) {
      if (value >= low && value <= high) {
        yield value;
      }
    }
  }
}

export const integerAttack = (
  truth: Truth,
  cells: Cells,
  relations: readonly Relation[],
  rule: Rule
) => {
  const bounds = boundsOf(truth, cells, rule);
  const cap = 2 * Math.max(0, ...Object.values(truth)) + 10;
  const names = [
    ...new Set([
      ...Object.keys(truth),
      ...relations.flatMap(({ terms }) => terms.map(([name]) => name)),
    ]),
  ];
  const box: Ranges = new Map(
    names.map((name): [string, Range] => {
      const [low, high] = bounds.get(name) ?? [0, Number.POSITIVE_INFINITY];
      return [name, [low, Math.min(high, cap)]];
    })
  );
  const exists = (fixed: ReadonlyMap<string, Range>) => {
    let nodes = 0;
    const visit = (start: Ranges | undefined): boolean => {
      const ranges = start && propagate(relations, start);
      if (ranges === undefined) {
        return false;
      }
      nodes++;
      if (nodes > SEARCH_LIMIT) {
        throw new Error("the brute-force attacker hit its search limit");
      }
      const open = names.find((name) => {
        const [low, high] = ranges.get(name) ?? [0, 0];
        return low < high;
      });
      if (open === undefined) {
        return true;
      }
      const range = ranges.get(open) ?? [0, 0];
      const first = Math.min(
        Math.max(truth[open] ?? range[0], range[0]),
        range[1]
      );
      for (const value of around(first, range)) {
        if (visit(new Map(ranges).set(open, [value, value]))) {
          return true;
        }
      }
      return false;
    };
    return visit(new Map([...box, ...fixed]));
  };
  const sensitive = sensitiveCells(truth, cells, rule.minCell);
  const small = sensitive.filter((name) => (truth[name] ?? 0) < rule.minCell);
  const nonZero =
    small.length > 0 &&
    !exists(new Map(small.map((name): [string, Range] => [name, [0, 0]])));
  const pinned = sensitive.filter((name) => {
    const value = truth[name] ?? 0;
    const [low, high] = box.get(name) ?? [0, 0];
    return ![
      [low, value - 1],
      [value + 1, high],
    ].some(
      ([from = 0, to = 0]) =>
        from <= to && exists(new Map([[name, [from, to] as const]]))
    );
  });
  return { nonZero, pinned };
};

export const jsonl = (rows: readonly ExportRow[]) =>
  rows.map((each) => `${encodeLine(each)}\n`).join("");
