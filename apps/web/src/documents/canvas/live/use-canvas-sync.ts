import type {
  Document,
  DocumentOperationId,
} from "@avazal/schema/documents/documents";
import { useMutation, useMutationState, useQuery } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import {
  publishDocument,
  refreshDocument,
} from "@/documents/api/document-sync-api";
import { documentKeys } from "@/documents/api/documents-queries";
import {
  canvasOperationPollInterval,
  canvasOperationQuery,
  trackCanvasOperation,
} from "@/documents/canvas/live/canvas-operation-query";
import { transientRetry } from "@/documents/transient-retry";
import { INLINE_ERRORS } from "@/errors/error-policy";

const SYNC_DELAY_MS = 900;
const RETRY_FAILED_MS = 30_000;

const canvasRefreshKey = (operationId: DocumentOperationId | undefined) =>
  ["canvas-refresh", operationId] as const;

export function useCanvasSync(document: Document, paused: boolean) {
  const publish = useMutation({
    mutationFn: publishDocument,
    ...transientRetry,
    meta: INLINE_ERRORS,
    onSuccess: (result, _variables, _onMutateResult, { client }) =>
      trackCanvasOperation(
        client,
        result,
        ({ documentId: id, id: operationId }) => {
          const refresh = client.getMutationCache().build(client, {
            mutationKey: canvasRefreshKey(operationId),
            mutationFn: () => refreshDocument(id),
            meta: INLINE_ERRORS,
            onSuccess: (refreshed) => {
              client.setQueryData(documentKeys.detail(id), refreshed);
            },
            onSettled: () =>
              Promise.all([
                client.invalidateQueries({
                  queryKey: documentKeys.history(id),
                }),
                client.invalidateQueries({ queryKey: documentKeys.list() }),
              ]),
          });
          refresh.execute(undefined).catch(() => undefined);
        }
      ),
  });
  const operation = useQuery({
    ...canvasOperationQuery(document.node.id, publish.data),
    enabled: false,
  });
  const refresh = useMutationState({
    filters: { mutationKey: canvasRefreshKey(publish.data?.id), exact: true },
    select: (mutation) => mutation.state.status,
  }).at(-1);
  const state = operation.data?.state;
  const draft = document.draft;
  const stale =
    draft !== null && draft.baseRevisionId !== document.node.revisionId;
  const pending =
    publish.isPending ||
    canvasOperationPollInterval(operation.data) !== false ||
    refresh === "pending";
  const failed =
    publish.isError ||
    state === "failed" ||
    operation.isError ||
    refresh === "error";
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
  const retry = () => send(true);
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
