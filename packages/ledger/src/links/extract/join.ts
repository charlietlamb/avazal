import type { LinkModel } from "../model/link-model";
import { inRoles, roleOf } from "../model/roles";
import type { JoinKey } from "../model/rows";
import { openAt } from "./lifecycle";
import {
  attributeOf,
  type LinkEvent,
  millisOf,
  textAt,
  textsAt,
} from "./link-event";

export interface Joined {
  readonly key: JoinKey;
  readonly matcher: LinkEvent;
  readonly owner: LinkEvent;
}

export interface Joins {
  readonly conflicts: readonly string[];
  readonly joined: readonly Joined[];
}

const tupleOf = (event: LinkEvent, paths: readonly string[]) => {
  const values = paths.map((path) => textAt(event, path));
  return values.every((value) => value !== undefined)
    ? JSON.stringify(values)
    : undefined;
};

const claimsOf = (event: LinkEvent, paths: readonly string[]) =>
  paths
    .reduce<string[][]>(
      (tuples, path) =>
        tuples.flatMap((tuple) =>
          textsAt(event, path).map((value) => [...tuple, value])
        ),
      [[]]
    )
    .map((tuple) => JSON.stringify(tuple));

const sameScope = (key: JoinKey, left: LinkEvent, right: LinkEvent) =>
  key.same.every((name) => {
    const value = attributeOf(left, name);
    return value !== undefined && value === attributeOf(right, name);
  });

const inWindow = (key: JoinKey, owner: LinkEvent, matcher: LinkEvent) => {
  if (key.within === undefined) {
    return true;
  }
  const gap = millisOf(matcher) - millisOf(owner);
  return gap >= 0 && gap <= key.within * 1000;
};

const isRole = (
  model: LinkModel,
  names: readonly string[],
  event: LinkEvent
) => {
  const role = roleOf(model, event.subject);
  return role !== undefined && inRoles(names, role);
};

const canMatch = (model: LinkModel, key: JoinKey, event: LinkEvent) =>
  isRole(model, key.from, event) &&
  !(key.unless ?? []).some((path) => textAt(event, path) !== undefined);

const before = (left: LinkEvent, right: LinkEvent) =>
  millisOf(left) - millisOf(right) || (left.id < right.id ? -1 : 1);

const answers = (key: JoinKey, owner: LinkEvent, matcher: LinkEvent) =>
  owner.subject !== matcher.subject &&
  sameScope(key, owner, matcher) &&
  inWindow(key, owner, matcher);

const ownersOf = (
  key: JoinKey,
  owners: readonly LinkEvent[],
  matcher: LinkEvent,
  matchable: readonly LinkEvent[]
) => {
  const value = tupleOf(matcher, key.match);
  const earlier = key.earliest
    ? matchable.filter(
        (other) =>
          before(other, matcher) < 0 && tupleOf(other, key.match) === value
      )
    : [];
  const found = owners.filter(
    (owner) =>
      value !== undefined &&
      claimsOf(owner, key.claim).includes(value) &&
      answers(key, owner, matcher) &&
      !earlier.some((other) => answers(key, owner, other)) &&
      (!key.live ||
        openAt(
          owners.filter((held) => held.subject === owner.subject),
          millisOf(matcher)
        ))
  );
  return [...Map.groupBy(found, (owner) => owner.subject).values()].flatMap(
    (group) => group.slice(0, 1)
  );
};

const keyJoins = (
  model: LinkModel,
  key: JoinKey,
  event: LinkEvent,
  context: readonly LinkEvent[]
): Joins => {
  const owners = context.filter((other) => isRole(model, [key.owner], other));
  const claims = isRole(model, [key.owner], event)
    ? claimsOf(event, key.claim)
    : [];
  const waiting = context.filter((other) => {
    const value = tupleOf(other, key.match);
    return (
      other.id !== event.id &&
      value !== undefined &&
      claims.includes(value) &&
      canMatch(model, key, other)
    );
  });
  const matchers = [
    ...(canMatch(model, key, event) ? [event] : []),
    ...waiting,
  ];
  const matchable = key.earliest
    ? context.filter((other) => canMatch(model, key, other))
    : [];
  const pairs = matchers.map((matcher) => ({
    matcher,
    found: ownersOf(key, owners, matcher, matchable),
  }));
  const conflicted = pairs.filter(
    ({ found }) => key.unique && found.length > 1
  );
  return {
    conflicts: conflicted.map(({ matcher }) => `${key.name}:${matcher.id}`),
    joined: pairs
      .filter(({ found }) => !(key.unique && found.length > 1))
      .flatMap(({ matcher, found }) =>
        found.map((owner) => ({ key, matcher, owner }))
      ),
  };
};

export const joins = (
  model: LinkModel,
  event: LinkEvent,
  context: readonly LinkEvent[]
): Joins => {
  const all = [event, ...context.filter((other) => other.id !== event.id)];
  const parts = model.keys.map((key) => keyJoins(model, key, event, all));
  return {
    conflicts: parts.flatMap((part) => part.conflicts),
    joined: parts.flatMap((part) => part.joined),
  };
};
