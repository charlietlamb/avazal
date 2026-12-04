import type { Interaction } from "@avazal/schema/contacts/contacts";
import { eligibility } from "./eligibility";
import { companyFromDomain, projectContact } from "./project-contact";

export interface ObservedInteraction {
  readonly bulk: boolean;
  readonly displayName: string | null;
  readonly interaction: Interaction;
}

export const hasEvidence = (history: readonly ObservedInteraction[]) =>
  history.some(
    ({ interaction }) =>
      interaction._tag === "EmailSent" || interaction._tag === "Met"
  );

const candidate = (
  address: string,
  history: readonly ObservedInteraction[],
  ownerAddresses: readonly string[]
) =>
  eligibility({
    address,
    ownerAddresses,
    wroteTo: history.some((entry) => entry.interaction._tag === "EmailSent"),
    met: history.some((entry) => entry.interaction._tag === "Met"),
    bulk: history.some((entry) => entry.bulk),
  });

export const isEligible = (
  address: string,
  history: readonly ObservedInteraction[],
  ownerAddresses: readonly string[]
) => candidate(address, history, ownerAddresses)._tag === "Eligible";

export const deriveContact = (
  addresses: readonly string[],
  history: readonly ObservedInteraction[],
  ownerAddresses: readonly string[],
  now: Date
) => {
  const primary = addresses[0] ?? "";
  const decided = candidate(primary, history, ownerAddresses);
  return {
    ...projectContact(
      history.map((entry) => entry.interaction),
      now
    ),
    name: history.findLast((entry) => entry.displayName)?.displayName ?? null,
    company: companyFromDomain(primary),
    internal: decided._tag === "Eligible" && decided.internal,
  };
};
