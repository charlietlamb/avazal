import { Effect } from "effect";
import { anchorPerson } from "../../identity/match/match-plan";
import type { LinkStore } from "../../links/store/link-store";
import type { ActorKey } from "../../schema/envelope";
import type { PersonId } from "../../schema/ids";
import { JoinNotFound, PersonNotFound } from "../../schema/people-errors";
import type { EventStore } from "../../store/event-store";
import { Caller } from "../caller";
import type { Directory } from "../directory";
import { asViewer } from "./viewer-of";

interface Join {
  readonly actor: ActorKey;
  readonly personId: PersonId;
}

const UNKNOWN_PERSON =
  "Pass a person who is a member or already has an identity in this organization";
const UNSEEN_ACTOR =
  "Pass an actor who has acted in this organization or is already joined to this person";

export const makeKnown = (
  store: LinkStore["Type"],
  events: EventStore["Type"],
  directory: Directory["Type"]
) => {
  const roster = Effect.flatMap(Caller, ({ orgId }) =>
    directory.members(orgId)
  );

  const isMember = (
    members: Effect.Effect.Success<typeof roster>,
    personId: PersonId
  ) => members.items.some((member) => member.personId === personId);

  const joinsOf = (personId: PersonId) =>
    asViewer(store.identities({ person: personId }));

  const join = <J extends Join>(wanted: J) =>
    Effect.gen(function* () {
      const [members, joins, seen] = yield* Effect.all(
        [
          roster,
          joinsOf(wanted.personId),
          asViewer(
            events
              .search({ actor: wanted.actor, limit: 1, format: "concise" })
              .pipe(Effect.catchTag("CursorRejected", Effect.die))
          ),
        ],
        { concurrency: "unbounded" }
      );
      const known =
        joins.length > 0 ||
        isMember(members, wanted.personId) ||
        wanted.personId === anchorPerson(wanted.actor);
      const actor =
        seen.items.length > 0 ||
        joins.some((joined) => joined.actor === wanted.actor);
      if (known && actor) {
        return wanted;
      }
      return yield* new JoinNotFound({
        actor: wanted.actor,
        personId: wanted.personId,
        hint: known ? UNSEEN_ACTOR : UNKNOWN_PERSON,
      });
    }).pipe(Effect.withSpan("Known.join"));

  const people = (ids: readonly PersonId[]) =>
    Effect.gen(function* () {
      const members = yield* roster;
      yield* Effect.forEach(
        ids.filter((personId) => !isMember(members, personId)),
        (personId) =>
          Effect.flatMap(joinsOf(personId), (joins) =>
            joins.length > 0
              ? Effect.void
              : new PersonNotFound({ personId, hint: UNKNOWN_PERSON })
          ),
        { concurrency: "unbounded", discard: true }
      );
    }).pipe(Effect.withSpan("Known.people"));

  const member = (personId: PersonId) =>
    Effect.map(roster, (members) => isMember(members, personId));

  return { join, member, people };
};
