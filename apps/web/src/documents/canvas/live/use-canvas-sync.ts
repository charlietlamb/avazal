import type { Document } from "@avazal/schema/documents/documents";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { POLL } from "@/data/policy";
import {
  fetchDocumentOperation,
  publishDocument,
  refreshDocument,
} from "@/documents/api/document-sync-api";
import { documentKeys, documentQuery } from "@/documents/api/documents-queries";
import { transientRetry } from "@/documents/transient-retry";
import { INLINE_ERRORS } from "@/errors/error-policy";

const SYNC_DELAY_MS = 900;
const RETRY_FAILED_MS = 30_000;

export function useCanvasSync(document: Document, paused: boolean) {
  const client = useQueryClient();
  const publish = useMutation({
    mutationFn: publishDocument,
    ...transientRetry,
    meta: INLINE_ERRORS,
  });
  const operation = useQuery({
    queryKey: documentKeys.operation(document.node.id, publish.data?.id),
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
        return POLL.live;
      }
      return state === "unknown" ? POLL.steady : false;
    },
    meta: INLINE_ERRORS,
  });
  const refresh = useMutation({
    mutationFn: (_published: boolean) => refreshDocument(document.node.id),
    meta: INLINE_ERRORS,
    onSuccess: (result, published) => {
      const id = result.node.id;
      client.setQueryData(documentQuery(id).queryKey, result);
      if (published) {
        client.invalidateQueries({ queryKey: documentKeys.history(id) });
        client.invalidateQueries({ queryKey: documentKeys.list() });
      }
    },
  });
  const state = operation.data?.state;
  const readBack = useEffectEvent((published: boolean) =>
    refresh.mutate(published)
  );
  useEffect(() => {
    if (state === "verified" || state === "conflict") {
      readBack(state === "verified");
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
  const send = (fresh: boolean) => {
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
  };
  const publishDraft = useEffectEvent(() => send(false));
  useEffect(() => {
    if (!ready) {
      return;
    }
    const timer = setTimeout(publishDraft, SYNC_DELAY_MS);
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
