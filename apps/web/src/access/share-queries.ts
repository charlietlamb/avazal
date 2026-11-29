import { queryOptions } from "@tanstack/react-query";
import type { ShareBackend, ShareRef } from "@/access/share-api";
import { INLINE_ERRORS } from "@/errors/error-policy";

const CANDIDATES_STALE_MS = 60_000;

export const grantsQuery = (backend: ShareBackend, ref: ShareRef) =>
  queryOptions({
    queryKey: ["access", "grants", ref._tag, ref.id],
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
