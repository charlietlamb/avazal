import { orgScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import {
  contact,
  contactEmail,
  contactInteraction,
  peopleProfile,
} from "@avazal/db/schema";
import { Schema } from "effect";

const OptionalText = Schema.NullOr(Schema.String);

const emailTag = (address: string) => `email:${address}`;

const addressLookup = {
  addressLookup: {
    from: "address",
    value: (cells: { readonly address: string }) => cells.address,
  },
} as const;

export const Contacts = sealedTable(contact, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: {
    name: OptionalText,
    company: OptionalText,
    title: OptionalText,
    photoUrl: OptionalText,
    nameOverride: OptionalText,
  },
});

export const ContactEmails = sealedTable(contactEmail, {
  scope: ["organizationId", orgScope],
  rowId: ["organizationId", "userId", "addressLookup"],
  cells: { address: Schema.String },
  lookups: addressLookup,
});

export const ContactInteractions = sealedTable(contactInteraction, {
  scope: ["organizationId", orgScope],
  rowId: ["organizationId", "userId", "sourceId", "kind", "addressLookup"],
  cells: { address: Schema.String, displayName: OptionalText },
  lookups: addressLookup,
});

export const PeopleProfiles = sealedTable(peopleProfile, {
  scope: ["organizationId", orgScope],
  rowId: ["accountId", "resourceName"],
  cells: {
    emails: Schema.Array(Schema.String),
    name: OptionalText,
    photoUrl: OptionalText,
    company: OptionalText,
    title: OptionalText,
  },
  search: {
    from: ["emails"],
    text: () => [],
    tags: (cells) => cells.emails.map(emailTag),
  },
});
