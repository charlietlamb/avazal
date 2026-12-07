import { ActorKey } from "../../schema/envelope";
import type { IdentityAssertion } from "../../schema/identity";
import { PersonId } from "../../schema/ids";
import type { IdentityTier } from "../../schema/tier";
import { hashedId } from "../../store/event-version";
import { autoLinks } from "./match-rules";
import { bestPair, clustersOf, scoredPairs } from "./match-pairs";
import { type MatchProfile, type PairScore, providerOf } from "./pair-score";

export interface CurrentJoin {
  readonly actor: string;
  readonly applied: boolean;
  readonly personId: string;
  readonly tier: IdentityTier;
}

export const ANCHOR_METHOD = "match-anchor";
const PROVIDER_RANK = ["slack", "linear", "github"];

const rankOf = (actor: string) => {
  const rank = PROVIDER_RANK.indexOf(providerOf(actor));
  return `${rank === -1 ? PROVIDER_RANK.length : rank}:${actor}`;
};

const byRank = (a: string, b: string) => (rankOf(a) < rankOf(b) ? -1 : 1);

export const anchorPerson = (actor: string) =>
  PersonId.make(hashedId("per", "actor", actor));

export const matchMethod = ({ signals }: PairScore) =>
  `match-${signals.join("-")}`;

export const matchPlan = (
  profiles: readonly MatchProfile[],
  joins: readonly CurrentJoin[]
): IdentityAssertion[] => {
  const applied = new Map(
    joins.filter((join) => join.applied).map((j) => [j.actor, j.personId])
  );
  const rejected = new Set(
    joins
      .filter((join) => join.tier === "rejected")
      .map((join) => `${join.actor} ${join.personId}`)
  );
  const pairs = scoredPairs(profiles);
  const target = new Map(applied);
  const out: IdentityAssertion[] = [];
  const join = (actor: string, personId: string, score?: PairScore) => {
    if (rejected.has(`${actor} ${personId}`)) {
      return;
    }
    target.set(actor, personId);
    out.push({
      actor: ActorKey.make(actor),
      personId: PersonId.make(personId),
      op: "assert",
      tier: score ? "inferred" : "verified",
      confidence: score?.confidence ?? 1,
      method: score ? matchMethod(score) : ANCHOR_METHOD,
    });
  };
  const personFor = (anchor: string) => {
    const known = target.get(anchor);
    if (known !== undefined) {
      return known;
    }
    join(anchor, anchorPerson(anchor));
    return target.get(anchor);
  };

  const linked = pairs.filter((pair) => autoLinks(pair.confidence));
  for (const members of clustersOf(linked)) {
    const people = new Set(members.flatMap((m) => applied.get(m) ?? []));
    if (people.size > 1) {
      continue;
    }
    const anchor =
      members.find((member) => applied.has(member)) ??
      members.toSorted(byRank)[0];
    const personId = personFor(anchor);
    for (const member of members.filter((m) => !target.has(m))) {
      const score = bestPair(linked, member);
      if (personId && score) {
        join(member, personId, score);
      }
    }
  }

  const suggested = pairs
    .filter((pair) => !autoLinks(pair.confidence))
    .toSorted((a, b) => b.confidence - a.confidence);
  for (const pair of suggested) {
    const [anchor, other] = [pair.left, pair.right].toSorted(
      (a, b) =>
        Number(target.has(b)) - Number(target.has(a)) || byRank(a, b)
    );
    if (target.has(other) || out.some((row) => row.actor === other)) {
      continue;
    }
    const personId = personFor(anchor);
    if (personId) {
      join(other, personId, pair);
      target.delete(other);
    }
  }
  return out;
};
