import { Effect, Schema } from "effect";
import { anchorPerson } from "../../identity/match/match-plan";
import { LinkStore } from "../../links/store/link-store";
import type { ActorKey } from "../../schema/envelope";
import { PersonId } from "../../schema/ids";
import { MemberNotMovable } from "../../schema/people-errors";
import type { PeopleMerge } from "../../schema/people-list";
import { linkJoin, mergePeople } from "./identity-decisions";
import type { makeKnown } from "./known-join";
import { asViewer } from "./viewer-of";

type Known = ReturnType<typeof makeKnown>;
type Party = PeopleMerge["from"];

const MEMBER_STAYS =
  "A workspace member keeps their own accounts; merge the other person into them instead";

const isPerson = Schema.is(PersonId);

const appliedPerson = (actor: ActorKey) =>
  Effect.flatMap(LinkStore, (store) => asViewer(store.people({ actor }))).pipe(
    Effect.map(({ match, people: [person] }) =>
      match === "exact" ? person?.personId : undefined
    )
  );

const join = (known: Known, actor: ActorKey, personId: PersonId) =>
  Effect.flatMap(known.join({ actor, personId }), linkJoin);

const seen = (known: Known, actor: ActorKey) =>
  Effect.zipRight(
    known.join({ actor, personId: anchorPerson(actor) }),
    appliedPerson(actor)
  );

const currentPerson = (known: Known, party: Party) =>
  isPerson(party)
    ? Effect.as(known.people([party]), party)
    : seen(known, party);

const movable = (known: Known, person: PersonId | undefined) =>
  person === undefined
    ? Effect.void
    : Effect.flatMap(known.member(person), (member) =>
        member
          ? new MemberNotMovable({ personId: person, hint: MEMBER_STAYS })
          : Effect.void
      );

const founded = (known: Known, actor: ActorKey) => {
  const person = anchorPerson(actor);
  return Effect.as(join(known, actor, person), person);
};

const target = (known: Known, party: Party) =>
  isPerson(party)
    ? Effect.as(known.people([party]), Effect.succeed(party))
    : Effect.map(seen(known, party), (person) =>
        person === undefined ? founded(known, party) : Effect.succeed(person)
      );

export const mergeParties = (known: Known) =>
  Effect.fn("IdentityDecisions.mergeParties")(function* ({
    from,
    into,
  }: PeopleMerge) {
    const current = yield* currentPerson(known, from);
    const settle = yield* target(known, into);
    yield* movable(known, current);
    const person = yield* settle;
    if (current === person) {
      return { from, into: person, moved: 0 };
    }
    const moved = isPerson(from)
      ? yield* mergePeople({ from, into: person })
      : yield* Effect.as(join(known, from, person), 1);
    return { from, into: person, moved };
  });
