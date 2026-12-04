import { type LinkAssertion, linkKey } from "./link";

export interface LogRow {
  readonly assertion: LinkAssertion;
  readonly key: string;
  readonly seq: number;
}

export const isHuman = (row: LogRow) =>
  row.assertion.tier === "confirmed" || row.assertion.tier === "rejected";

export const pairKey = (a: string, b: string) =>
  a < b ? `${a}\n${b}` : `${b}\n${a}`;

const later = (a: LogRow | undefined, b: LogRow) =>
  a === undefined || b.seq > a.seq ? b : a;

const rejectedPairs = (human: ReadonlyMap<string, LogRow>) => {
  const pairs = new Map<string, LogRow>();
  for (const row of human.values()) {
    if (row.assertion.tier === "rejected" && row.assertion.op === "assert") {
      const pair = pairKey(row.assertion.from, row.assertion.to);
      pairs.set(pair, later(pairs.get(pair), row));
    }
  }
  return pairs;
};

export const currentView = (
  log: Iterable<LogRow>,
  asOfSeq = Number.MAX_SAFE_INTEGER
) => {
  const human = new Map<string, LogRow>();
  const machine = new Map<string, LogRow>();
  for (const row of log) {
    if (row.seq <= asOfSeq) {
      const lane = isHuman(row) ? human : machine;
      lane.set(row.key, later(lane.get(row.key), row));
    }
  }
  const blocked = rejectedPairs(human);
  const view = new Map<string, LogRow>();
  for (const [key, row] of machine) {
    view.set(
      key,
      blocked.get(pairKey(row.assertion.from, row.assertion.to)) ?? row
    );
  }
  for (const [key, row] of human) {
    view.set(key, row);
  }
  return view;
};

export const isLive = (row: LogRow) =>
  row.assertion.op === "assert" && row.assertion.tier !== "rejected";

export const live = (view: ReadonlyMap<string, LogRow>) =>
  [...view.values()].filter(isLive);

const same = (a: LinkAssertion, b: LinkAssertion) =>
  a.op === b.op &&
  a.tier === b.tier &&
  a.method === b.method &&
  a.linkerVersion === b.linkerVersion &&
  Math.abs(a.confidence - b.confidence) < 0.005 &&
  JSON.stringify(a.evidence) === JSON.stringify(b.evidence);

export const revise = (
  previous: ReadonlyMap<string, LogRow>,
  next: readonly LinkAssertion[],
  refuted: ReadonlySet<string>,
  linkerVersion: string
): LinkAssertion[] => {
  const changes: LinkAssertion[] = [];
  const wanted = new Set<string>();
  for (const assertion of next) {
    const key = linkKey(assertion);
    wanted.add(key);
    const prior = previous.get(key);
    if (!(prior && (isHuman(prior) || same(prior.assertion, assertion)))) {
      changes.push(assertion);
    }
  }
  for (const key of refuted) {
    const prior = previous.get(key);
    if (prior && !wanted.has(key) && !isHuman(prior) && isLive(prior)) {
      changes.push({
        ...prior.assertion,
        op: "retract",
        linkerVersion,
        evidence: [],
      });
    }
  }
  return changes;
};
