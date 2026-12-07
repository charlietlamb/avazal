import { Schema } from "effect";
import { ActorKey } from "./envelope";
import { Exclusive } from "./exclusive";
import { PersonMatch } from "./identity";
import { DirectoryPerson } from "./people-directory";

export const MAX_PEOPLE = 5;

const ActorQuery = Exclusive({ actor: ActorKey });
const MeQuery = Exclusive({ me: Schema.Literal(true) });

export const JoinQuery = Schema.Union(ActorQuery, MeQuery);
export type JoinQuery = typeof JoinQuery.Type;

export const PeopleQuery = Schema.Union(
  ActorQuery,
  MeQuery,
  Exclusive({
    name: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(200)),
  })
);
export type PeopleQuery = typeof PeopleQuery.Type;

export const NamedPerson = DirectoryPerson.pipe(Schema.omit("image"));
export type NamedPerson = typeof NamedPerson.Type;

export const PeopleResult = Schema.Struct({
  match: Schema.Literal("exact", "candidates"),
  people: Schema.Array(Schema.Union(PersonMatch, NamedPerson)).pipe(
    Schema.maxItems(MAX_PEOPLE)
  ),
});
export type PeopleResult = typeof PeopleResult.Type;
