import { Schema } from "effect";
import { ActorKey } from "./envelope";
import { PersonMatch } from "./identity";

export const PeopleQuery = Schema.Union(
  Schema.Struct({ actor: ActorKey }),
  Schema.Struct({ me: Schema.Literal(true) })
);
export type PeopleQuery = typeof PeopleQuery.Type;

export const PeopleResult = Schema.Struct({
  match: Schema.Literal("exact", "candidates"),
  people: Schema.Array(PersonMatch).pipe(Schema.maxItems(5)),
});
export type PeopleResult = typeof PeopleResult.Type;
