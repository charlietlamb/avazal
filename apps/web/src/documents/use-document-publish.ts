import type { Document } from "@avazal/schema/documents";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import {
  fetchDocumentOperation,
  publishDocument,
  refreshDocument,
} from "@/documents/document-sync-api";
import { DOCUMENTS_KEY, documentQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { ApiError } from "@/lib/api";

const IGNORE = () => undefined;

export function useDocumentPublish(
  document: Document,
  markdown: string,
  saved: boolean
) {
  const client = useQueryClient();
  const publish = useMutation({
    mutationFn: publishDocument,
    retry: (attempt, error) =>
      attempt < 2 && !(error instanceof ApiError && error.status < 500),
    retryDelay: (attempt) => 1000 * 2 ** attempt,
    meta: INLINE_ERRORS,
  });
  const operation = useQuery({
    queryKey: [
      ...DOCUMENTS_KEY,
      document.node.id,
      "operation",
      publish.data?.id,
    ],
    enabled: publish.data !== undefined,
    queryFn: ({ signal }) => {
      if (!publish.data) {
        throw new Error("No sync operation");
      }
      return fetchDocumentOperation(document.node.id, publish.data.id, signal);
    },
    initialData: publish.data,
    refetchInterval: (query) => {
      const state = query.state.data?.state;
      if (state === "queued" || state === "applying") {
        return 1000;
      }
      return state === "unknown" ? 5000 : false;
    },
    meta: INLINE_ERRORS,
  });
  const refresh = useMutation({
    mutationFn: () => refreshDocument(document.node.id),
    meta: INLINE_ERRORS,
    onSuccess: (result) =>
      client.setQueryData(documentQuery(result.node.id).queryKey, result),
  });
  const state = operation.data?.state;
  const readBack = useEffectEvent(() => refresh.mutate());
  useEffect(() => {
    if (state === "verified" || state === "conflict") {
      readBack();
    }
  }, [state, operation.data?.id]);
  const draft = document.draft;
  const conflict =
    draft !== null && draft.baseRevisionId !== document.node.revisionId;
  const pending =
    publish.isPending ||
    state === "queued" ||
    state === "applying" ||
    refresh.isPending;
  const rejectedAsConflict =
    state === "conflict" &&
    draft?.generation === publish.variables?.expectedGeneration;
  const blocked =
    rejectedAsConflict ||
    state === "unknown" ||
    state === "failed" ||
    publish.isError ||
    operation.isError ||
    refresh.isError;
  const publishable =
    document.source?.canWrite === true &&
    draft !== null &&
    saved &&
    markdown === draft.markdown &&
    !(pending || blocked || conflict);
  const publishDraft = () => {
    if (!publishable) {
      return;
    }
    refresh.mutateAsync().then((latest) => {
      const latestDraft = latest.draft;
      if (
        latestDraft === null ||
        latestDraft.baseRevisionId !== latest.node.revisionId
      ) {
        return;
      }
      publish.mutate({
        id: latest.node.id,
        expectedGeneration: latestDraft.generation,
        idempotencyKey: `publish:${latestDraft.revisionId}`,
        bodyWrite: "replace-document",
      });
    }, IGNORE);
  };
  return {
    conflict,
    operation,
    pending,
    publish,
    publishable,
    publishDraft,
    refresh,
    state,
  };
}
