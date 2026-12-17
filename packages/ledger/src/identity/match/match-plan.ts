import { Effect } from "effect";
import { ActorKey } from "../../schema/envelope";
import type { IdentityAssertion } from "../../schema/identity";
import { PersonId } from "../../schema/ids";
import type { IdentityTier } from "../../schema/tier";
import { hashedId } from "../../store/event-version";
import { bestPair, clustersOf, type Pair, scoredPairs } from "./match-pairs";
import { autoLinks } from "./match-rules";
import { type MatchProfile, type PairScore, providerOf } from "./pair-score";

export interface CurrentJoin {
  readonly actor: string;
  readonly applied: boolean;
  readonly personId: string;
  readonly tier: IdentityTier;
}

const ANCHOR_METHOD = "match-anchor";
const PROVIDER_RANK = ["slack", "linear", "github"];

const rankOf = (actor: string) => {
  const rank = PROVIDER_RANK.indexOf(providerOf(actor));
  return `${rank === -1 ? PROVIDER_RANK.length : rank}:${actor}`;
};

const byRank = (a: string, b: string) => (rankOf(a) < rankOf(b) ? -1 : 1);

export const anchorPerson = (actor: string) =>
  PersonId.make(hashedId("per", "actor", actor));

const matchMethod = ({ signals }: PairScore) => `match-${signals.join("-")}`;

const planFromPairs = (
  profiles: readonly MatchProfile[],
  joins: readonly CurrentJoin[],
  scored: readonly Pair[]
): IdentityAssertion[] => {
  const applied = new Map(
    joins.filter((join) => join.applied).map((j) => [j.actor, j.personId])
  );
  const known = new Set(
    joins.map((join) => `${join.actor} ${join.personId} ${join.applied}`)
  );
  const members = Map.groupBy(
    [
      ...applied,
      ...profiles.map(({ actor }) => [actor, anchorPerson(actor)] as const),
    ],
    ([, personId]) => personId as string
  );
  const rejected = new Set(
    joins
      .filter((join) => join.tier === "rejected")
      .flatMap((join) =>
        (members.get(join.personId) ?? []).flatMap(([actor]) => [
          `${join.actor} ${actor}`,
          `${actor} ${join.actor}`,
        ])
      )
  );
  const pending = new Set(
    joins
      .filter((join) => join.tier === "inferred" && !join.applied)
      .map((join) => join.actor)
  );
  const pairs = scored.filter(
    (pair) => !rejected.has(`${pair.left} ${pair.right}`)
  );
  const decided = new Set(
    joins.filter((join) => join.tier === "confirmed").map((join) => join.actor)
  );
  const target = new Map(applied);
  const out: IdentityAssertion[] = [];
  const join = (actor: string, personId: string, score?: PairScore) => {
    target.set(actor, personId);
    const applies = score === undefined || autoLinks(score.confidence);
    if (known.has(`${actor} ${personId} ${applies}`)) {
      return;
    }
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
    const anchors = new Set<string>(members.map(anchorPerson));
    const people = new Set(members.flatMap((m) => applied.get(m) ?? []));
    const owners = [...people].filter(
      (person) => people.size === 1 || !anchors.has(person)
    );
    if (owners.length !== Math.min(people.size, 1)) {
      continue;
    }
    const anchor =
      members.find((member) => applied.get(member) === owners[0]) ??
      members.toSorted(byRank)[0];
    const personId = personFor(anchor);
    const movable = (member: string) => {
      const current = target.get(member);
      return (
        current === undefined ||
        (current !== personId && anchors.has(current) && !decided.has(member))
      );
    };
    for (const member of members.filter(movable)) {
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
      (a, b) => Number(target.has(b)) - Number(target.has(a)) || byRank(a, b)
    );
    if (
      target.has(other) ||
      pending.has(other) ||
      out.some((row) => row.actor === other)
    ) {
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

export const matchPlan = <E, R>(
  profiles: readonly MatchProfile[],
  readJoins: Effect.Effect<readonly CurrentJoin[], E, R>
) =>
  Effect.gen(function* () {
    const pairs = yield* scoredPairs(profiles);
    return planFromPairs(profiles, yield* readJoins, pairs);
  });
