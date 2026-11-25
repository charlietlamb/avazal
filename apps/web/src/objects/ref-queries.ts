import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { richTextRefUrls } from "@avazal/schema/refs/link-urls";
import { type ObjectRef, refKey } from "@avazal/schema/refs/object-ref";
import { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import { ResolvedRefs } from "@avazal/schema/refs/refs-api";
import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { jsonBody, requestJson } from "@/lib/network/api";
import { refBatcher } from "@/objects/ref-batch";

const REF_STALE_MS = 60_000;
const MIN_SEARCH_LENGTH = 2;

const ownHost = () => globalThis.location?.host ?? null;

export const refOf = (url: string): ObjectRef | null =>
  parseRef(url, ownHost());

const resolveBatched = refBatcher((urls) =>
  requestJson(ResolvedRefs, "/v1/refs/resolve", jsonBody("POST", { urls }))
);

export const refQuery = (url: string, ref: ObjectRef) => {
  const key = refKey(ref);
  return queryOptions({
    queryKey: ["ref", key],
    queryFn: () => resolveBatched(key, url),
    staleTime: REF_STALE_MS,
    meta: INLINE_ERRORS,
  });
};

export const seedRefs = <
  Page extends { readonly refs?: ResolvedRefs | undefined },
>(
  client: QueryClient,
  page: Page,
  contents: readonly { readonly content: RichText }[]
) => {
  const resolved = page.refs;
  for (const url of contents.flatMap(({ content }) =>
    richTextRefUrls(content)
  )) {
    const ref = refOf(url);
    if (ref !== null) {
      const key = refKey(ref);
      client.setQueryData(refQuery(url, ref).queryKey, resolved?.[key] ?? null);
    }
  }
  return page;
};

const seedFound = (client: QueryClient, found: readonly ObjectSummary[]) => {
  for (const summary of found) {
    const ref = refOf(summary.url);
    if (ref !== null) {
      client.setQueryData(refQuery(summary.url, ref).queryKey, summary);
    }
  }
  return found;
};

export const refSearchQuery = (text: string | null) => {
  const q = text?.trim() ?? "";
  return queryOptions({
    queryKey: ["ref-search", q],
    queryFn:
      q.length < MIN_SEARCH_LENGTH
        ? skipToken
        : async ({ client, signal }) => {
            const found = await requestJson(
              Schema.Array(ObjectSummary),
              `/v1/refs/search?${new URLSearchParams({ q })}`,
              { signal }
            );
            return seedFound(client, found);
          },
    placeholderData: keepPreviousData,
    staleTime: REF_STALE_MS,
  });
};
