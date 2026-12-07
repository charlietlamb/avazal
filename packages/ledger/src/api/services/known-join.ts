import { Effect } from "effect";
import type { LinkStore } from "../../links/store/link-store";
import type { ActorKey } from "../../schema/envelope";
import type { PersonId } from "../../schema/ids";
import { JoinNotFound } from "../../schema/people-errors";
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

export const makeKnownJoin =
  (
    store: LinkStore["Type"],
    events: EventStore["Type"],
    directory: Directory["Type"]
  ) =>
  <J extends Join>(join: J) =>
    Effect.gen(function* () {
      const { orgId } = yield* Caller;
      const [members, joins, seen] = yield* Effect.all(
        [
          directory.members(orgId),
          asViewer(store.identities({ person: join.personId })),
          asViewer(
            events
              .search({ actor: join.actor, limit: 1, format: "concise" })
              .pipe(Effect.catchTag("CursorRejected", Effect.die))
          ),
        ],
        { concurrency: "unbounded" }
      );
      const person =
        joins.length > 0 ||
        members.items.some((member) => member.personId === join.personId);
      const actor =
        seen.items.length > 0 ||
        joins.some((known) => known.actor === join.actor);
      if (person && actor) {
        return join;
      }
      return yield* new JoinNotFound({
        actor: join.actor,
        personId: join.personId,
        hint: person ? UNSEEN_ACTOR : UNKNOWN_PERSON,
      });
    }).pipe(Effect.withSpan("KnownJoin.check"));
