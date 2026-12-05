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

export const goldAsOf = (
  links: readonly SourcedLink[],
  firstSeen: (subject: string) => string | undefined
) => {
  const bySubject = new Map<string, GoldLink[]>();
  const own = (subject: string, link: GoldLink) =>
    bySubject.set(subject, [...(bySubject.get(subject) ?? []), link]);
  for (const { from, to, rel, workItem } of links) {
    const fromAt = firstSeen(from);
    const toAt = firstSeen(to);
    if (fromAt && toAt && Date.parse(toAt) > Date.parse(fromAt)) {
      own(to, { to: from, rel, workItem });
    } else {
      own(from, { to, rel, workItem });
    }
  }
  return (subject: string): readonly GoldLink[] => bySubject.get(subject) ?? [];
};

const edge = (target: string, relation: string) => `${target}\n${relation}`;

export const scoreEvent = (
  gold: readonly GoldLink[],
  decisions: readonly LinkDecision[],
  itemsOf: (subject: string) => ReadonlySet<string>
): EventVerdict => {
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
