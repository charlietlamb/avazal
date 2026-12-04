import { Effect, Layer, Schema } from "effect";
import { LinkStore } from "../../src/links/store/link-store";
import { LinkStoreLive } from "../../src/links/store/link-store-live";
import { IdentityAssertion } from "../../src/schema/identity";
import { OrganizationId, PersonId } from "../../src/schema/ids";
import { EvidenceQuote, LinkAssertion, LinkRef } from "../../src/schema/link";
import { PeopleQuery, PeopleResult } from "../../src/schema/people-find";
import { EventStoreLive } from "../../src/store/event-store-live";
import { Viewer } from "../../src/store/viewer";
import { withStore } from "./test-store";

export const linkLayer = withStore(Layer.merge(EventStoreLive, LinkStoreLive));

const decode = <A, I>(schema: Schema.Schema<A, I>, input: I) =>
  Effect.orDie(Schema.decodeUnknown(schema)(input));

const encoded =
  <A, I>(schema: Schema.Schema<A, I>) =>
  <E, R>(self: Effect.Effect<A, E, R>) =>
    Effect.flatMap(self, (value) => Effect.orDie(Schema.encode(schema)(value)));

type LinkInput = Partial<Schema.Schema.Encoded<typeof LinkAssertion>>;

export const assertion = (input: LinkInput = {}) => ({
  from: "pr:acme/app:1",
  to: "ticket:ENG-1",
  rel: "fixes",
  op: "assert" as const,
  tier: "extracted" as const,
  confidence: 0.9,
  method: "rule",
  linkerVersion: "1.0",
  evidence: [],
  ...input,
});

export const assertLinks = (org: string, inputs: readonly LinkInput[]) =>
  Effect.flatMap(
    Effect.forEach(inputs, (input) => decode(LinkAssertion, assertion(input))),
    (assertions) =>
      Effect.flatMap(LinkStore, (store) =>
        store.assert(OrganizationId.make(org), assertions)
      )
  ).pipe(Effect.orDie);

export const identify = (
  org: string,
  inputs: readonly Schema.Schema.Encoded<typeof IdentityAssertion>[]
) =>
  Effect.flatMap(
    Effect.forEach(inputs, (input) => decode(IdentityAssertion, input)),
    (assertions) =>
      Effect.flatMap(LinkStore, (store) =>
        store.identify(OrganizationId.make(org), assertions)
      )
  ).pipe(Effect.orDie);

const asPerson = (org: string, person?: string) =>
  Effect.provideService(Viewer, {
    orgId: OrganizationId.make(org),
    principal: `per_${org}`,
    ...(person ? { person: PersonId.make(person) } : {}),
  });

export const evidenceOf = (
  org: string,
  link: Schema.Schema.Encoded<typeof LinkRef>
) =>
  Effect.flatMap(decode(LinkRef, link), (decoded) =>
    Effect.flatMap(LinkStore, (store) => store.evidence(decoded))
  ).pipe(encoded(Schema.Array(EvidenceQuote)), asPerson(org), Effect.orDie);

export const people = (
  org: string,
  query: Schema.Schema.Encoded<typeof PeopleQuery>,
  person?: string
) =>
  Effect.flatMap(decode(PeopleQuery, query), (decoded) =>
    Effect.flatMap(LinkStore, (store) => store.people(decoded))
  ).pipe(encoded(PeopleResult), asPerson(org, person), Effect.orDie);
