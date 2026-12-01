import type {
  DocumentId,
  DocumentOperationId,
  DocumentRevisionId,
} from "@avazal/schema/documents/documents";
import { queryOptions } from "@tanstack/react-query";
import { POLL } from "@/data/policy";
import {
  fetchDocument,
  fetchDocumentHistory,
  fetchDocuments,
} from "@/documents/api/documents-api";
import { INLINE_ERRORS } from "@/errors/error-policy";

const ALL = ["documents"] as const;

export const documentKeys = {
  all: ALL,
  list: () => [...ALL, "list"] as const,
  detail: (id: DocumentId) => [...ALL, id] as const,
  history: (id: DocumentId) => [...ALL, id, "history"] as const,
  revision: (id: DocumentId, revisionId: DocumentRevisionId | null) =>
    [...ALL, id, "revision", revisionId] as const,
  operation: (id: DocumentId, operationId: DocumentOperationId | undefined) =>
    [...ALL, id, "operation", operationId] as const,
};

export const documentsQuery = () =>
  queryOptions({
    queryKey: documentKeys.list(),
    queryFn: ({ signal }) => fetchDocuments(signal),
    staleTime: 30_000,
    gcTime: 30 * 60_000,
    meta: INLINE_ERRORS,
  });
export const documentQuery = (id: DocumentId) =>
  queryOptions({
    queryKey: documentKeys.detail(id),
    queryFn: ({ signal }) => fetchDocument(id, signal),
    staleTime: 15_000,
    gcTime: 30 * 60_000,
    refetchInterval: POLL.slow,
    meta: INLINE_ERRORS,
  });
export const documentHistoryQuery = (id: DocumentId) =>
  queryOptions({
    queryKey: documentKeys.history(id),
    queryFn: ({ signal }) => fetchDocumentHistory(id, signal),
    meta: INLINE_ERRORS,
  });
