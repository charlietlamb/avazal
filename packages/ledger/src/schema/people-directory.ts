import { Schema } from "effect";
import { ActorKey } from "./envelope";
import { PersonId } from "./ids";
import { Text } from "./text";
import { IdentityTier } from "./tier";

const DirectoryAccount = Schema.Struct({
  actor: ActorKey,
  name: Schema.optional(Text(200)),
  tier: Schema.optional(IdentityTier),
});

export const DirectoryPerson = Schema.Struct({
  personId: Schema.optional(PersonId),
  name: Text(200),
  email: Schema.optional(Text(320)),
  image: Schema.optional(Text(2048)),
  member: Schema.Boolean,
  lastSeenAt: Schema.optional(Schema.DateTimeUtc),
  accounts: Schema.NonEmptyArray(DirectoryAccount).pipe(Schema.maxItems(100)),
});
export type DirectoryPerson = typeof DirectoryPerson.Type;

export const PeopleDirectory = Schema.Struct({
  items: Schema.Array(DirectoryPerson).pipe(Schema.maxItems(1000)),
});
export type PeopleDirectory = typeof PeopleDirectory.Type;
