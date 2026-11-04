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

const SYNC_DELAY_MS = 900;
const RETRY_FAILED_MS = 30_000;

export function useCanvasSync(document: Document, paused: boolean) {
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
  const stale =
    draft !== null && draft.baseRevisionId !== document.node.revisionId;
  const pending =
    publish.isPending ||
    state === "queued" ||
    state === "applying" ||
    state === "unknown" ||
    refresh.isPending;
  const failed =
    publish.isError ||
    state === "failed" ||
    operation.isError ||
    refresh.isError;
  const conflict =
    state === "conflict" &&
    draft !== null &&
    draft.generation === publish.variables?.expectedGeneration;
  const ready =
    document.source?.canWrite === true &&
    draft !== null &&
    !(stale || paused || pending || failed || conflict);
  const send = useEffectEvent((fresh: boolean) => {
    if (draft === null) {
      return;
    }
    publish.mutate({
      id: document.node.id,
      expectedGeneration: draft.generation,
      idempotencyKey: fresh
        ? crypto.randomUUID()
        : `publish:${draft.revisionId}`,
      bodyWrite: "replace-document",
    });
  });
  useEffect(() => {
    if (!ready) {
      return;
    }
    const timer = setTimeout(() => send(false), SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready, draft?.revisionId]);
  const retry = () => {
    refresh.reset();
    send(true);
  };
  const retryLater = useEffectEvent(retry);
  useEffect(() => {
    if (!failed) {
      return;
    }
    const timer = setTimeout(retryLater, RETRY_FAILED_MS);
    return () => clearTimeout(timer);
  }, [failed]);
  return {
    conflict,
    failed,
    operation: operation.data,
    pending,
    retry,
    stale,
  };
}
