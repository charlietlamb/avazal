import { Schema } from "effect";
import { normalizeAddress } from "./eligibility";

export const GooglePerson = Schema.Struct({
  resourceName: Schema.String,
  metadata: Schema.optional(
    Schema.Struct({ deleted: Schema.optional(Schema.Boolean) })
  ),
  names: Schema.optional(
    Schema.Array(Schema.Struct({ displayName: Schema.optional(Schema.String) }))
  ),
  emailAddresses: Schema.optional(
    Schema.Array(Schema.Struct({ value: Schema.optional(Schema.String) }))
  ),
  photos: Schema.optional(
    Schema.Array(
      Schema.Struct({
        url: Schema.optional(Schema.String),
        default: Schema.optional(Schema.Boolean),
      })
    )
  ),
  organizations: Schema.optional(
    Schema.Array(
      Schema.Struct({
        name: Schema.optional(Schema.String),
        title: Schema.optional(Schema.String),
      })
    )
  ),
});
export type GooglePerson = typeof GooglePerson.Type;

export type PersonChange =
  | { readonly _tag: "Removed"; readonly resourceName: string }
  | {
      readonly _tag: "Upserted";
      readonly resourceName: string;
      readonly profile: PeopleProfile;
    };

export interface PeopleProfile {
  readonly company: string | null;
  readonly emails: readonly string[];
  readonly name: string | null;
  readonly photoUrl: string | null;
  readonly title: string | null;
}

export interface EnrichedFields {
  readonly company: string | null;
  readonly name: string | null;
  readonly photoUrl: string | null;
  readonly title: string | null;
}

const firstOf = (
  profiles: readonly PeopleProfile[],
  field: (profile: PeopleProfile) => string | null
) => profiles.map(field).find((value) => value !== null) ?? null;

/* Profiles arrive in address order, so the primary address's profile wins.
   The user's name override is applied on read (contactDisplayName). */
export const enrichContact = (
  derived: { readonly company: string | null; readonly name: string | null },
  profiles: readonly PeopleProfile[]
): EnrichedFields => ({
  name: firstOf(profiles, (profile) => profile.name) ?? derived.name,
  company: firstOf(profiles, (profile) => profile.company) ?? derived.company,
  photoUrl: firstOf(profiles, (profile) => profile.photoUrl),
  title: firstOf(profiles, (profile) => profile.title),
});

const present = (value: string | undefined) =>
  value === undefined || value.trim() === "" ? null : value.trim();

export const personChange = (person: GooglePerson): PersonChange => {
  const emails = [
    ...new Set(
      (person.emailAddresses ?? []).flatMap(({ value }) =>
        present(value) === null ? [] : [normalizeAddress(value ?? "")]
      )
    ),
  ];
  if (person.metadata?.deleted || emails.length === 0) {
    return { _tag: "Removed", resourceName: person.resourceName };
  }
  const organization = person.organizations?.[0];
  return {
    _tag: "Upserted",
    resourceName: person.resourceName,
    profile: {
      emails,
      name: present(person.names?.[0]?.displayName),
      photoUrl: present(person.photos?.find((photo) => !photo.default)?.url),
      company: present(organization?.name),
      title: present(organization?.title),
    },
  };
};
