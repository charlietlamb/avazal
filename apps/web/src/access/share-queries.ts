import type { ShareableRef } from "@avazal/schema/access/object-ref";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { Option, Schema } from "effect";
import type { ShareBackend } from "@/access/share-api";
import { INLINE_ERRORS } from "@/errors/error-policy";

const CANDIDATES_STALE_MS = 60_000;

const grantsKey = (kind: string, id: string) =>
  ["access", "grants", kind, id] as const;

export const grantsQuery = (backend: ShareBackend, ref: ShareableRef) =>
  queryOptions({
    queryKey: grantsKey(ref._tag, ref.id),
    queryFn: ({ signal }) => backend.fetchGrants(ref, signal),
    meta: INLINE_ERRORS,
  });

export const candidatesQuery = (backend: ShareBackend) =>
  queryOptions({
    queryKey: ["access", "candidates"],
    queryFn: ({ signal }) => backend.fetchCandidates(signal),
    staleTime: CANDIDATES_STALE_MS,
    meta: INLINE_ERRORS,
  });

const decodeSharedChanged = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Struct({ kind: Schema.String, id: Schema.String }))
);

export const refreshSharedGrants = (client: QueryClient, data: unknown) => {
  const changed = decodeSharedChanged(data);
  if (Option.isSome(changed)) {
    client.invalidateQueries({
      queryKey: grantsKey(changed.value.kind, changed.value.id),
    });
  }
};
