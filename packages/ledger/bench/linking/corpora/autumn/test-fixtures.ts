import { expect } from "bun:test";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  boundsOf,
  type Cells,
  type Range,
  type Relation,
  type Rule,
  sensitiveCells,
  type Truth,
} from "./disclosure";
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

const pinned = (
  relations: readonly Relation[],
  bounds: ReadonlyMap<string, Range>,
  targets: readonly string[]
) => {
  const low = new Map<string, number>();
  const high = new Map<string, number>();
  for (const name of [
    ...targets,
    ...relations.flatMap(({ terms }) => terms.map(([each]) => each)),
  ]) {
    const [from, to] = bounds.get(name) ?? [0, Number.POSITIVE_INFINITY];
    low.set(name, from);
    high.set(name, to);
  }
  const tighten = (name: string, from: number, to: number) => {
    const before = [low.get(name) ?? 0, high.get(name) ?? 0];
    low.set(name, Math.max(before[0] ?? 0, Math.ceil(from - 1e-9)));
    high.set(name, Math.min(before[1] ?? 0, Math.floor(to + 1e-9)));
    return low.get(name) !== before[0] || high.get(name) !== before[1];
  };
  for (let changed = true, round = 0; changed && round < 500; round++) {
    changed = false;
    for (const relation of relations) {
      relation.terms.forEach(([name, coefficient], at) => {
        let restLow = 0;
        let restHigh = 0;
        relation.terms.forEach(([other, weight], index) => {
          if (index !== at) {
            const ends = [
              weight * (low.get(other) ?? 0),
              weight * (high.get(other) ?? 0),
            ];
            restLow += Math.min(...ends);
            restHigh += Math.max(...ends);
          }
        });
        const least = relation.atMost ? Number.NEGATIVE_INFINITY : -restHigh;
        const most = -restLow;
        const [from, to] =
          coefficient > 0
            ? [least / coefficient, most / coefficient]
            : [most / coefficient, least / coefficient];
        changed = tighten(name, from, to) || changed;
      });
    }
  }
  return targets.filter(
    (name) => (high.get(name) ?? 0) <= (low.get(name) ?? 0)
  );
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
) =>
  pinned(
    relations,
    boundsOf(truth, cells, rule),
    sensitiveCells(truth, cells, rule.minCell)
  );

export const jsonl = (rows: readonly ExportRow[]) =>
  rows.map((each) => `${encodeLine(each)}\n`).join("");
