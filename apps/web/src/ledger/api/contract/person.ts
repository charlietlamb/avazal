import type { IdentityTier } from "@avazal/ledger/schema/tier";
import type { EventView } from "@/ledger/api/contract/event";
import type { SourceKind } from "@/ledger/api/contract/source";

export type PersonLatest = Pick<
  EventView,
  "data" | "id" | "occurredAt" | "text" | "title" | "type"
>;

type PersonId = `per_${string}`;

export interface PersonRef {
  readonly id: PersonId;
  readonly image?: string;
  readonly name: string;
}

export interface Account {
  readonly handle: string;
  readonly key: string;
  readonly kind: SourceKind;
  readonly tier?: IdentityTier;
}

export interface Person extends ActorPerson {
  readonly accounts: readonly Account[];
  readonly email?: string;
  readonly lastSeenAt?: string;
  readonly latest?: PersonLatest;
  readonly member: boolean;
  readonly personId?: PersonId;
  readonly team: boolean;
}

export interface IdentitySuggestion {
  readonly account: Account;
  readonly id: string;
  readonly person: PersonRef;
}

export interface LinkedPerson {
  readonly accounts: readonly Account[];
  readonly person: PersonRef;
}

export interface Identities {
  readonly linked: readonly LinkedPerson[];
  readonly suggestions: readonly IdentitySuggestion[];
  readonly unlinked: readonly Account[];
}

export type ActorPerson = Omit<PersonRef, "id"> & { readonly id: string };
