import type { LinkModel } from "../model/link-model";
import { inRoles, roleOf } from "../model/roles";
import type { JoinKey } from "../model/rows";
import { openAt } from "./lifecycle";
import { attributeOf, type LinkEvent, millisOf, textAt } from "./link-event";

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

const sameScope = (key: JoinKey, left: LinkEvent, right: LinkEvent) =>
  key.same.every((name) => {
    const value = attributeOf(left, name);
    return value !== undefined && value === attributeOf(right, name);
  });

const isRole = (
  model: LinkModel,
  names: readonly string[],
  event: LinkEvent
) => {
  const role = roleOf(model, event.subject);
  return role !== undefined && inRoles(names, role);
};

const ownersOf = (
  key: JoinKey,
  owners: readonly LinkEvent[],
  matcher: LinkEvent
) => {
  const value = tupleOf(matcher, key.match);
  const found = owners.filter(
    (owner) =>
      value !== undefined &&
      owner.subject !== matcher.subject &&
      tupleOf(owner, key.claim) === value &&
      sameScope(key, owner, matcher) &&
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
  const claim = tupleOf(event, key.claim);
  const waiting =
    claim !== undefined && isRole(model, [key.owner], event)
      ? context.filter(
          (other) =>
            other.id !== event.id &&
            isRole(model, key.from, other) &&
            tupleOf(other, key.match) === claim
        )
      : [];
  const matchers = [
    ...(isRole(model, key.from, event) ? [event] : []),
    ...waiting,
  ];
  const pairs = matchers.map((matcher) => ({
    matcher,
    found: ownersOf(key, owners, matcher),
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
