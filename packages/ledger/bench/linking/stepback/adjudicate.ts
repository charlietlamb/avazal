import type { LinkInput } from "../../../src/links/link-input";
import type { LinkDecision } from "../arena/contract";
import type { Arena } from "../arena/tiers";
import { type Adjudication, adjudications, type Verdict } from "./adjudication";

type World = Arena["world"];

const pair = (from: string, to: string) => `${from}\n${to}`;
const withVerdict = (...verdicts: Verdict[]) =>
  adjudications.filter(({ verdict }) => verdicts.includes(verdict));
const pairs = (entries: readonly Adjudication[]) =>
  new Set(entries.map(({ from, to }) => pair(from, to)));

export const adjudicate = (world: World) => {
  const dropped = pairs(withVerdict("unreachable", "demote"));
  const acceptable = pairs(withVerdict("acceptable", "demote"));
  const twins = new Map(
    withVerdict("twin").map(({ from, to }) => [from, to] as const)
  );
  const required = withVerdict("required").map((entry) => {
    const [workItem = entry.to] = world.truth.itemsOf(entry.to);
    const rel = entry.rel ?? "refs";
    return {
      from: entry.from,
      fromSubject: entry.from,
      source: entry.from,
      to: entry.to,
      rel,
      cls: "adjudicated",
      evidence: "adjudicated",
      workItem,
    };
  });
  const links = [
    ...world.truth.links.filter(
      ({ fromSubject, to }) => !dropped.has(pair(fromSubject, to))
    ),
    ...required,
  ];
  const goldOf = Map.groupBy(links, ({ fromSubject }) => fromSubject);
  const rewrite = (
    focal: LinkInput,
    decisions: readonly LinkDecision[]
  ): LinkDecision[] => {
    const gold = goldOf.get(focal.subject) ?? [];
    return decisions.flatMap((decision) => {
      const twin = twins.get(decision.target);
      const target =
        twin && twin !== focal.subject && decision.level === "exact"
          ? twin
          : decision.target;
      const edge = gold.find(({ to }) => to === target);
      if (!edge && acceptable.has(pair(focal.subject, target))) {
        return [];
      }
      return [
        { ...decision, target, relation: edge?.rel ?? decision.relation },
      ];
    });
  };
  return {
    world: { ...world, truth: { ...world.truth, links } } as World,
    rewrite,
  };
};
