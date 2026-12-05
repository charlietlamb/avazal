import type { LinkDecision } from "./contract";

export interface GoldLink {
  readonly rel: string;
  readonly to: string;
  readonly workItem: string;
}

export interface SourcedLink extends GoldLink {
  readonly from: string;
}

export const MEASURES = ["legacy", "d1", "exactOnly"] as const;
export type EventVerdict = Record<(typeof MEASURES)[number], boolean>;

const LINK_BACK_REL: ReadonlyMap<string, string> = new Map([
  ["child_of", "contains"],
  ["contains", "child_of"],
  ["discusses", "refs"],
  ["fixes", "refs"],
  ["implements", "refs"],
  ["refs", "refs"],
  ["touches", "touches"],
]);

const linkBackRel = (rel: string) => {
  const back = LINK_BACK_REL.get(rel);
  if (!back) {
    throw new Error(`no link-back relation for a re-attributed "${rel}" link`);
  }
  return back;
};

export const goldAsOf = (
  links: readonly SourcedLink[],
  firstSeen: (subject: string) => string | undefined
) => {
  const bySubject = new Map<string, GoldLink[]>();
  const moved: SourcedLink[] = [];
  const own = (subject: string, link: GoldLink) =>
    bySubject.set(subject, [...(bySubject.get(subject) ?? []), link]);
  for (const { from, to, rel, workItem } of links) {
    const fromAt = firstSeen(from);
    const toAt = firstSeen(to);
    if (fromAt && toAt && Date.parse(toAt) > Date.parse(fromAt)) {
      const back = { to: from, rel: linkBackRel(rel), workItem };
      own(to, back);
      moved.push({ from: to, ...back });
    } else {
      own(from, { to, rel, workItem });
    }
  }
  return {
    moved,
    of: (subject: string): readonly GoldLink[] => bySubject.get(subject) ?? [],
  };
};

export const goldOfWorld = (
  inputs: readonly { readonly occurredAt: string; readonly subject: string }[],
  links: readonly (GoldLink & { readonly fromSubject: string })[]
) => {
  const firstSeen = new Map<string, string>();
  for (const { subject, occurredAt } of inputs) {
    const seen = firstSeen.get(subject);
    if (!seen || Date.parse(occurredAt) < Date.parse(seen)) {
      firstSeen.set(subject, occurredAt);
    }
  }
  return goldAsOf(
    links.map(({ fromSubject, to, rel, workItem }) => ({
      from: fromSubject,
      to,
      rel,
      workItem,
    })),
    (subject) => firstSeen.get(subject)
  );
};

export interface RunRow {
  readonly decisions: readonly LinkDecision[];
  readonly failedCalls?: number;
  readonly failure?: unknown;
  readonly id: string;
}

export const healthyDecisions = (
  rows: readonly RunRow[],
  focalIds: readonly string[]
) => {
  const ids = rows.map(({ id }) => id);
  const expected = new Set(focalIds);
  if (
    ids.length !== expected.size ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => expected.has(id))
  ) {
    throw new Error(
      `run has ${ids.length} rows but the tier has ${expected.size} focals, or their ids differ`
    );
  }
  return new Map(
    rows
      .filter(
        ({ failure, failedCalls }) => failure === undefined && !failedCalls
      )
      .map(({ id, decisions }) => [id, decisions])
  );
};

const RUN = /^[\w-]+\.(.+)-L1-dev-live-r(\d+)-/u;

export const runFiles = (files: readonly string[], repeatCount: number) => {
  const byArm = new Map<string, Map<number, string>>();
  for (const file of files) {
    const match = RUN.exec(file);
    if (!(match?.[1] && match[2])) {
      continue;
    }
    const repeat = Number(match[2]);
    const byRepeat = byArm.get(match[1]) ?? new Map<number, string>();
    const earlier = byRepeat.get(repeat);
    if (earlier) {
      throw new Error(
        `two run files for ${match[1]} r${repeat}: ${earlier} and ${file}`
      );
    }
    if (repeat < 1 || repeat > repeatCount) {
      throw new Error(
        `${file} is repeat ${repeat}, outside the ${repeatCount} expected`
      );
    }
    byArm.set(match[1], byRepeat.set(repeat, file));
  }
  if (byArm.size === 0) {
    throw new Error("no L1/dev run files found");
  }
  return byArm;
};

export const unscoredRows = (
  runs: ReadonlyMap<string, ReadonlyMap<number, ReadonlyMap<string, unknown>>>,
  arms: readonly string[],
  repeats: readonly number[],
  focalCount: number
) =>
  arms.flatMap((name) =>
    repeats.flatMap((repeat) => {
      const rows = runs.get(name)?.get(repeat);
      if (!rows) {
        return [`${name} r${repeat}: no run file`];
      }
      return rows.size < focalCount
        ? [`${name} r${repeat}: ${focalCount - rows.size}`]
        : [];
    })
  );

const edge = (target: string, relation: string) => `${target}\n${relation}`;

export const scoreEvent = (
  gold: readonly GoldLink[],
  decisions: readonly LinkDecision[] | undefined,
  itemsOf: (subject: string) => ReadonlySet<string>
): EventVerdict => {
  if (!decisions) {
    return { legacy: false, d1: false, exactOnly: false };
  }
  const live = decisions.filter(({ abstain }) => !abstain);
  const goldItems = new Set(gold.map(({ workItem }) => workItem));
  const itemOf = (target: string) => {
    const items = [...itemsOf(target)];
    return items.find((item) => goldItems.has(item)) ?? items[0] ?? target;
  };
  const goldEdges = new Set(gold.map(({ to, rel }) => edge(to, rel)));
  const goldItemRels = new Set(
    gold.map(({ workItem, rel }) => edge(workItem, rel))
  );
  const exact = live.filter(({ level }) => level === "exact");
  const work = live.filter(({ level }) => level === "work");
  const exactEdges = new Set(
    exact.map(({ target, relation }) => edge(target, relation))
  );
  const workItemRels = new Set(
    work.map(({ target, relation }) => edge(itemOf(target), relation))
  );
  const pickedItems = new Set(live.map(({ target }) => itemOf(target)));
  const inGoldItem = ({ target, relation }: LinkDecision) =>
    goldItemRels.has(edge(itemOf(target), relation));
  const exactSetMatches =
    exactEdges.size === goldEdges.size &&
    [...exactEdges].every((key) => goldEdges.has(key));
  return {
    legacy:
      live.every(inGoldItem) &&
      [...goldItems].every((item) => pickedItems.has(item)),
    d1:
      [...exactEdges].every((key) => goldEdges.has(key)) &&
      work.every(inGoldItem) &&
      gold.every(
        ({ to, rel, workItem }) =>
          exactEdges.has(edge(to, rel)) || workItemRels.has(edge(workItem, rel))
      ),
    exactOnly: exactSetMatches && work.length === 0,
  };
};
