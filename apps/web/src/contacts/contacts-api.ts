import {
  ContactDetail,
  type ContactId,
  type ContactPatch,
  ContactSuggestion,
  ContactSummary,
} from "@avazal/schema/contacts";
import { labelRank, matchesWords } from "@avazal/schema/match";
import {
  type QueryClient,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { STREAMED } from "@/data/policy";
import { INLINE_ERRORS } from "@/errors/error-policy";
import type { Address } from "@/mail/addresses";
import { jsonBody, request } from "@/mail/mail-api";

const CONTACTS_PATH = "/v1/contacts";
const CONTACTS_STALE_MS = 60_000;
const SEARCH_STALE_MS = 30_000;

export const CONTACTS_KEY = ["contacts"] as const;

const decodeList = Schema.decodeUnknownSync(Schema.Array(ContactSummary));
const decodeDetail = Schema.decodeUnknownSync(ContactDetail);
const decodeSuggestions = Schema.decodeUnknownSync(
  Schema.Array(ContactSuggestion)
);

export const contactsListQuery = queryOptions({
  queryKey: [...CONTACTS_KEY, "list"],
  queryFn: async ({ signal }) =>
    decodeList(await (await request(CONTACTS_PATH, { signal })).json()),
  ...STREAMED,
});

const SUGGESTION_LIMIT = 8;

const contactRank = (contact: ContactSummary, typed: string) =>
  Math.max(labelRank(contact.email, typed), labelRank(contact.name, typed));

export const contactsMatching =
  (typed: string) =>
  (contacts: readonly ContactSummary[]): readonly Address[] =>
    typed.trim() === ""
      ? []
      : contacts
          .map((contact) => ({ contact, rank: contactRank(contact, typed) }))
          .filter(({ rank }) => rank > 0)
          .toSorted(
            (left, right) =>
              right.rank - left.rank ||
              (right.contact.lastInteractionAt?.getTime() ?? 0) -
                (left.contact.lastInteractionAt?.getTime() ?? 0)
          )
          .slice(0, SUGGESTION_LIMIT)
          .map(({ contact: { name, email } }) => ({ name, email }));

export const withServerMatches = (
  local: readonly Address[],
  remote: readonly Address[],
  typed: string
): readonly Address[] => {
  const shown = new Set(local.map(({ email }) => email));
  return [
    ...local,
    ...remote.filter(
      ({ name, email }) => !shown.has(email) && matchesWords(typed, name, email)
    ),
  ].slice(0, SUGGESTION_LIMIT);
};

export const needsServerMatches = (local: readonly Address[]) =>
  local.length < SUGGESTION_LIMIT;

export const contactDetailQuery = (contactId: ContactId) =>
  queryOptions({
    queryKey: [...CONTACTS_KEY, "detail", contactId],
    queryFn: async ({ signal }) =>
      decodeDetail(
        await (
          await request(`${CONTACTS_PATH}/${contactId}`, { signal })
        ).json()
      ),
    staleTime: CONTACTS_STALE_MS,
  });

export function useUpdateContact() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      contactId,
      patch,
    }: {
      readonly contactId: ContactId;
      readonly patch: ContactPatch;
    }) => request(`${CONTACTS_PATH}/${contactId}`, jsonBody("PATCH", patch)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: CONTACTS_KEY }),
  });
}

const fetchSuggestions = async (
  q: string,
  signal: AbortSignal
): Promise<readonly Address[]> => {
  const response = await request(
    `${CONTACTS_PATH}/search?${new URLSearchParams({ q })}`,
    { signal }
  );
  return decodeSuggestions(await response.json()).map(({ name, email }) => ({
    name,
    email,
  }));
};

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
