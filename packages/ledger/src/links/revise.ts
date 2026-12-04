import { type LinkAssertion, linkKey } from "./link";

export interface LogRow {
  readonly assertion: LinkAssertion;
  readonly key: string;
  readonly seq: number;
}

const human = (row: LogRow | undefined) =>
  row?.assertion.tier === "confirmed" || row?.assertion.tier === "rejected";

export const currentView = (
  log: readonly LogRow[],
  asOfSeq = Number.MAX_SAFE_INTEGER
) => {
  const view = new Map<string, LogRow>();
  for (const row of log) {
    if (row.seq > asOfSeq) {
      continue;
    }
    const existing = view.get(row.key);
    if (human(existing) && !human(row)) {
      continue;
    }
    if (!existing || row.seq > existing.seq) {
      view.set(row.key, row);
    }
  }
  return view;
};

export const live = (view: ReadonlyMap<string, LogRow>) =>
  [...view.values()].filter(
    (row) => row.assertion.op === "assert" && row.assertion.tier !== "rejected"
  );

const same = (a: LinkAssertion, b: LinkAssertion) =>
  a.op === b.op &&
  a.tier === b.tier &&
  Math.abs(a.confidence - b.confidence) < 0.01 &&
  a.method === b.method;

export const revise = (
  previous: ReadonlyMap<string, LogRow>,
  next: readonly LinkAssertion[],
  linkerVersion: string
): LinkAssertion[] => {
  const wanted = new Map(
    next.map((assertion) => [linkKey(assertion), assertion])
  );
  const changes: LinkAssertion[] = [];
  for (const [key, assertion] of wanted) {
    const prior = previous.get(key);
    if (human(prior)) {
      continue;
    }
    if (!(prior && same(prior.assertion, assertion))) {
      changes.push(assertion);
    }
  }
  for (const [key, row] of previous) {
    if (!(wanted.has(key) || human(row)) && row.assertion.op === "assert") {
      changes.push({
        ...row.assertion,
        op: "retract",
        linkerVersion,
        evidence: [],
      });
    }
  }
  return changes;
};
