import {
  ContactDetail,
  type ContactId,
  type ContactPatch,
  ContactSuggestion,
  ContactSummary,
} from "@avazal/schema/contacts/contacts";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";
import type { Address } from "@/mail/compose/recipients/addresses";

const CONTACTS_PATH = "/v1/contacts";
const ContactSummaries = Schema.Array(ContactSummary);
const ContactSuggestions = Schema.Array(ContactSuggestion);

export const fetchContacts = (signal: AbortSignal) =>
  requestJson(ContactSummaries, CONTACTS_PATH, { signal });

export const fetchContact = (contactId: ContactId, signal: AbortSignal) =>
  requestJson(ContactDetail, `${CONTACTS_PATH}/${contactId}`, { signal });

export const updateContact = (contactId: ContactId, patch: ContactPatch) =>
  request(`${CONTACTS_PATH}/${contactId}`, jsonBody("PATCH", patch));

export const fetchSuggestions = async (
  q: string,
  signal: AbortSignal
): Promise<readonly Address[]> => {
  const suggestions = await requestJson(
    ContactSuggestions,
    `${CONTACTS_PATH}/search?${new URLSearchParams({ q })}`,
    { signal }
  );
  return suggestions.map(({ name, email }) => ({ name, email }));
};
