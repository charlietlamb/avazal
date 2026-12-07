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

const mergePair = { from: PersonId, into: PersonId };

export const PeopleMerge = Schema.Struct(mergePair).pipe(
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

export const PeopleMerged = Schema.Struct({
  ...mergePair,
  moved: Schema.NonNegativeInt,
});
