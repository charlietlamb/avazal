import { Schema } from "effect";
import { ActorKey, EventType } from "./envelope";
import { EventId, PersonId } from "./ids";
import { Text } from "./text";
import { IdentityTier } from "./tier";

const DirectoryAccount = Schema.Struct({
  actor: ActorKey,
  name: Schema.optional(Text(200)),
  tier: Schema.optional(IdentityTier),
});

export const LATEST_TEXT_MAX = 280;

const DirectoryEvent = Schema.Struct({
  id: EventId,
  type: EventType,
  title: Text(300),
  text: Schema.optional(Text(LATEST_TEXT_MAX)),
  data: Schema.optional(
    Schema.Record({
      key: Schema.String,
      value: Schema.Union(Schema.String, Schema.Number, Schema.Boolean),
    })
  ),
  occurredAt: Schema.DateTimeUtc,
});

export const DirectoryPerson = Schema.Struct({
  personId: Schema.optional(PersonId),
  name: Text(200),
  email: Schema.optional(Text(320)),
  image: Schema.optional(Text(2048)),
  member: Schema.Boolean.annotations({
    description: "Signed in to this Avazal organization",
  }),
  team: Schema.Boolean.annotations({
    description:
      "In the organization's own team: an Avazal member, or a linked account that is a full member of the connected Slack workspace, GitHub organization or Linear workspace. Guests, Slack Connect users and outside collaborators are not",
  }),
  lastSeenAt: Schema.optional(Schema.DateTimeUtc),
  latest: Schema.optional(DirectoryEvent).annotations({
    description: "The person's most recent event across their accounts",
  }),
  accounts: Schema.NonEmptyArray(DirectoryAccount).pipe(Schema.maxItems(100)),
});
export type DirectoryPerson = typeof DirectoryPerson.Type;

export const PeopleDirectory = Schema.Struct({
  items: Schema.Array(DirectoryPerson).pipe(Schema.maxItems(1000)),
});
export type PeopleDirectory = typeof PeopleDirectory.Type;
