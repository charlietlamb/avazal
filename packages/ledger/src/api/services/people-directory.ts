import { Array as Arr, DateTime, Order } from "effect";
import { isPersonActor } from "../../identity/person-actor";
import { NAME_MAX, personName, rankedActors } from "../../identity/person-name";
import type {
  DirectoryPerson,
  PeopleDirectory,
} from "../../schema/people-directory";
import type { IdentityJoin } from "../../schema/people-list";
import type { Member, Members } from "../../schema/settings";
import type { ActorSeen } from "../../store/actors-seen";
import type { SeenEvent } from "../../store/seen-event";
import { githubImage } from "./linked-images";

const GITHUB_LOGIN = /^github:(?:user|bot):(.+)$/;

type Account = DirectoryPerson["accounts"][number];
type Latest = NonNullable<DirectoryPerson["latest"]>;

const latestOf = (events: readonly SeenEvent[]): Latest | undefined => {
  const [newest] = events.toSorted(
    (a, b) => b.occurredAt.getTime() - a.occurredAt.getTime()
  );
  return newest
    ? ({
        ...newest,
        occurredAt: DateTime.unsafeMake(newest.occurredAt),
      } as Latest)
    : undefined;
};

const byName = Order.mapInput(Order.string, (person: DirectoryPerson) =>
  person.name.toLowerCase()
);

export const peopleDirectory = (
  members: Members,
  joins: readonly IdentityJoin[],
  seen: readonly ActorSeen[]
): PeopleDirectory => {
  const seenBy = new Map(seen.map((actor) => [actor.actor, actor]));
  const nameOf = (actor: string) =>
    (seenBy.get(actor)?.name ?? GITHUB_LOGIN.exec(actor)?.[1])?.slice(
      0,
      NAME_MAX
    );
  const isPerson = (actor: string) => isPersonActor(actor, nameOf(actor));
  const applied = joins.filter((join) => join.applied && isPerson(join.actor));
  const tiers = new Map(
    applied.map((join) => [join.actor as string, join.tier])
  );
  const accountOf = (actor: string): Account => {
    const name = nameOf(actor);
    const tier = tiers.get(actor);
    return {
      actor: actor as Account["actor"],
      ...(name ? { name } : {}),
      ...(tier ? { tier } : {}),
    };
  };

  const entry = (
    actors: Arr.NonEmptyReadonlyArray<string>,
    member: Member | undefined
  ): DirectoryPerson => {
    const accounts = Arr.map(actors, accountOf);
    const ranked = rankedActors(actors, nameOf);
    const lastSeen = actors.flatMap(
      (actor) => seenBy.get(actor)?.lastSeenAt ?? []
    );
    const latest = latestOf(
      actors.flatMap((actor) => seenBy.get(actor)?.latest ?? [])
    );
    const image =
      member?.image ??
      ranked
        .map((actor) => seenBy.get(actor)?.image ?? githubImage(actor))
        .find(Boolean);
    return {
      name: member?.name ?? personName(actors, nameOf),
      member: member !== undefined,
      team:
        member !== undefined ||
        actors.some((actor) => seenBy.get(actor)?.team === true),
      accounts,
      ...(member ? { email: member.email } : {}),
      ...(image ? { image } : {}),
      ...(latest ? { latest } : {}),
      ...(lastSeen.length > 0
        ? { lastSeenAt: DateTime.unsafeMake(Math.max(...lastSeen.map(Number))) }
        : {}),
    };
  };

  const linked = new Set(tiers.keys());
  const membersById = new Map(
    members.items.map((member) => [member.personId as string, member])
  );
  const people = Object.values(
    Arr.groupBy(applied, (join) => join.personId)
  ).map((personJoins) => {
    const { personId } = Arr.headNonEmpty(personJoins);
    return {
      ...entry(
        Arr.map(personJoins, (join) => join.actor as string),
        membersById.get(personId)
      ),
      personId,
    };
  });
  const outside = seen
    .filter(({ actor }) => !linked.has(actor) && isPerson(actor))
    .map(({ actor }) => entry([actor], undefined));
  return { items: Arr.sort([...people, ...outside], byName) };
};
