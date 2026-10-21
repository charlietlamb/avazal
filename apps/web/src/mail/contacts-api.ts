import { ContactSuggestion } from "@avazal/schema/contacts";
import {
  type QueryClient,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import type { Address } from "@/mail/addresses";
import { request } from "@/mail/mail-api";

const SEARCH_PATH = "/v1/contacts/search";
const SEARCH_STALE_MS = 30_000;

const decodeSuggestions = Schema.decodeUnknownSync(
  Schema.Array(ContactSuggestion)
);

const searchText = (typed: string) => typed.trim().toLowerCase();

const fetchSuggestions = async (
  q: string,
  signal: AbortSignal
): Promise<readonly Address[]> => {
  const response = await request(
    `${SEARCH_PATH}?${new URLSearchParams({ q })}`,
    { signal }
  );
  return decodeSuggestions(await response.json()).map(({ name, email }) => ({
    name,
    email,
  }));
};

export const contactSuggestionsQuery = (typed: string) => {
  const q = searchText(typed);
  return queryOptions({
    queryKey: ["contacts", "search", q],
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
