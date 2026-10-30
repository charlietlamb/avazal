import type { DocumentId } from "@avazal/schema/documents";
import { queryOptions } from "@tanstack/react-query";
import {
  fetchDocument,
  fetchDocumentHistory,
  fetchDocuments,
} from "@/documents/documents-api";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const DOCUMENTS_KEY = ["documents"] as const;
export const documentsQuery = () =>
  queryOptions({
    queryKey: [...DOCUMENTS_KEY, "list"],
    queryFn: ({ signal }) => fetchDocuments(signal),
    meta: INLINE_ERRORS,
  });
export const documentQuery = (id: DocumentId) =>
  queryOptions({
    queryKey: [...DOCUMENTS_KEY, id],
    queryFn: ({ signal }) => fetchDocument(id, signal),
    staleTime: 15_000,
    gcTime: 30 * 60_000,
    refetchInterval: 15_000,
    meta: INLINE_ERRORS,
  });
export const documentHistoryQuery = (id: DocumentId) =>
  queryOptions({
    queryKey: [...DOCUMENTS_KEY, id, "history"],
    queryFn: ({ signal }) => fetchDocumentHistory(id, signal),
    meta: INLINE_ERRORS,
  });
