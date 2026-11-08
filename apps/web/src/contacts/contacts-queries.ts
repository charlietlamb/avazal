import type { ContactId } from "@avazal/schema/contacts/contacts";
import {
  type QueryClient,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import {
  fetchContact,
  fetchContacts,
  fetchSuggestions,
} from "@/contacts/contacts-api";
import { STREAMED } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import type { Address } from "@/mail/compose/recipients/addresses";

const CONTACTS_STALE_MS = 60_000;
const SEARCH_STALE_MS = 30_000;

export const CONTACTS_KEY = ["contacts"] as const;

export const contactsListQuery = queryOptions({
  queryKey: [...CONTACTS_KEY, "list"],
  queryFn: ({ signal }) => fetchContacts(signal),
  ...STREAMED,
});

export const contactDetailQuery = (contactId: ContactId) =>
  queryOptions({
    queryKey: [...CONTACTS_KEY, "detail", contactId],
    queryFn: ({ signal }) => fetchContact(contactId, signal),
    staleTime: CONTACTS_STALE_MS,
  });

export const contactSuggestionsQuery = (typed: string) => {
  const q = typed.trim().toLowerCase();
  return queryOptions({
    queryKey: [...CONTACTS_KEY, "search", q],
    queryFn: q === "" ? skipToken : ({ signal }) => fetchSuggestions(q, signal),
    staleTime: SEARCH_STALE_MS,
    retry: false,
    meta: INLINE_ERRORS,
  });
};

export const cachedSuggestions = (
  queryClient: QueryClient,
  texts: readonly string[]
): readonly Address[] =>
  texts.flatMap(
    (text) =>
      queryClient.getQueryData(contactSuggestionsQuery(text).queryKey) ?? []
  );
