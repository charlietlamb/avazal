import { Effect } from "effect";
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
  const personOf = (personId: PersonId) =>
    Effect.gen(function* () {
      const { orgId } = yield* Caller;
      const [members, joins] = yield* Effect.all(
        [
          directory.members(orgId),
          asViewer(store.identities({ person: personId })),
        ],
        { concurrency: "unbounded" }
      );
      const known =
        joins.length > 0 ||
        members.items.some((member) => member.personId === personId);
      return { known, joins };
    });

  const join = <J extends Join>(wanted: J) =>
    Effect.gen(function* () {
      const [person, seen] = yield* Effect.all(
        [
          personOf(wanted.personId),
          asViewer(
            events
              .search({ actor: wanted.actor, limit: 1, format: "concise" })
              .pipe(Effect.catchTag("CursorRejected", Effect.die))
          ),
        ],
        { concurrency: "unbounded" }
      );
      const actor =
        seen.items.length > 0 ||
        person.joins.some((known) => known.actor === wanted.actor);
      if (person.known && actor) {
        return wanted;
      }
      return yield* new JoinNotFound({
        actor: wanted.actor,
        personId: wanted.personId,
        hint: person.known ? UNSEEN_ACTOR : UNKNOWN_PERSON,
      });
    }).pipe(Effect.withSpan("Known.join"));

  const people = (ids: readonly PersonId[]) =>
    Effect.forEach(
      ids,
      (personId) =>
        Effect.flatMap(personOf(personId), ({ known }) =>
          known
            ? Effect.void
            : new PersonNotFound({ personId, hint: UNKNOWN_PERSON })
        ),
      { concurrency: "unbounded", discard: true }
    ).pipe(Effect.withSpan("Known.people"));

  return { join, people };
};
