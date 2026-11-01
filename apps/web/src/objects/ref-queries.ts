import type { RichText } from "@avazal/schema/chat-rich-text";
import { richTextUrls } from "@avazal/schema/refs/link-urls";
import { type ObjectRef, refKey } from "@avazal/schema/refs/object-ref";
import { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import { MAX_RESOLVE_URLS, ResolvedRefs } from "@avazal/schema/refs/refs-api";
import {
  keepPreviousData,
  type QueryClient,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { Schema } from "effect";
import { jsonBody, request } from "@/mail/mail-api";

const REF_STALE_MS = 60_000;
const MIN_SEARCH_LENGTH = 2;
const decodeResolved = Schema.decodeUnknownSync(ResolvedRefs);
const decodeFound = Schema.decodeUnknownSync(Schema.Array(ObjectSummary));

const ownHost = () => globalThis.location?.host ?? null;

export const refOf = (url: string): ObjectRef | null =>
  parseRef(url, ownHost());

interface Pending {
  readonly reject: (error: unknown) => void;
  readonly resolve: (summary: ObjectSummary | null) => void;
  readonly url: string;
}

let queue = new Map<string, Pending[]>();

const flush = async () => {
  const batch = queue;
  queue = new Map();
  const keys = [...batch.keys()];
  for (let start = 0; start < keys.length; start += MAX_RESOLVE_URLS) {
    const chunk = keys.slice(start, start + MAX_RESOLVE_URLS);
    const waiting = chunk.flatMap((key) => batch.get(key) ?? []);
    try {
      const response = await request(
        "/v1/refs/resolve",
        jsonBody("POST", {
          urls: chunk.map((key) => batch.get(key)?.[0]?.url ?? ""),
        })
      );
      const resolved = decodeResolved(await response.json());
      for (const key of chunk) {
        for (const pending of batch.get(key) ?? []) {
          pending.resolve(resolved[key] ?? null);
        }
      }
    } catch (error) {
      for (const pending of waiting) {
        pending.reject(error);
      }
    }
  }
};

const resolveBatched = (key: string, url: string) =>
  new Promise<ObjectSummary | null>((resolve, reject) => {
    if (queue.size === 0) {
      setTimeout(flush, 0);
    }
    queue.set(key, [...(queue.get(key) ?? []), { url, resolve, reject }]);
  });

export const refQuery = (url: string, ref: ObjectRef) => {
  const key = refKey(ref);
  return queryOptions({
    queryKey: ["ref", key],
    queryFn: () => resolveBatched(key, url),
    staleTime: REF_STALE_MS,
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
  for (const url of contents.flatMap(({ content }) => richTextUrls(content))) {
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
            const response = await request(
              `/v1/refs/search?${new URLSearchParams({ q })}`,
              { signal }
            );
            return seedFound(client, decodeFound(await response.json()));
          },
    placeholderData: keepPreviousData,
    staleTime: REF_STALE_MS,
  });
};
