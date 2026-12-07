import { Schema } from "effect";
import { ActorKey } from "./envelope";
import { PersonMatch } from "./identity";
import { PersonId } from "./ids";
import { LinkMethod, LogWritten } from "./link";

export const IdentityJoin = Schema.Struct({
  actor: ActorKey,
  ...PersonMatch.fields,
  applied: Schema.Boolean,
  method: Schema.optionalWith(LinkMethod, { nullable: true }),
});
export type IdentityJoin = typeof IdentityJoin.Type;

export const IdentityQuery = Schema.Struct({
  person: Schema.optional(PersonId),
  suggested: Schema.optional(Schema.Boolean),
});
export type IdentityQuery = typeof IdentityQuery.Type;

const PersonView = Schema.Struct({
  personId: PersonId,
  actors: Schema.Array(IdentityJoin.pipe(Schema.omit("personId"))).pipe(
    Schema.maxItems(100)
  ),
});

export const PeopleList = Schema.Struct({
  items: Schema.Array(PersonView).pipe(Schema.maxItems(100)),
});

export const Suggestions = Schema.Struct({
  items: Schema.Array(IdentityJoin).pipe(Schema.maxItems(100)),
});

export const PeopleDecide = Schema.Struct({
  actor: ActorKey,
  personId: PersonId,
  decision: Schema.Literal("confirm", "reject"),
});

export const PeopleLink = Schema.Struct({
  actor: ActorKey,
  personId: PersonId,
});

export const PeopleParty = Schema.Union(PersonId, ActorKey);

export const PeopleMerge = Schema.Struct({
  from: PeopleParty,
  into: PeopleParty,
}).pipe(
  Schema.filter(
    ({ from, into }) => from !== into || "Merge two different people"
  )
);

export type PeopleMerge = typeof PeopleMerge.Type;

export const IdentityDecided = Schema.Struct({
  actor: ActorKey,
  personId: PersonId,
  outcome: LogWritten,
});

export interface PersonPair {
  readonly from: PersonId;
  readonly into: PersonId;
}

export const PeopleMerged = Schema.Struct({
  from: PeopleParty,
  into: PersonId,
  moved: Schema.NonNegativeInt,
});
