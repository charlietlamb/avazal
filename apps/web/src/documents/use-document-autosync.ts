import type { PublishDocument } from "@avazal/schema/document-sync";
import type { Document } from "@avazal/schema/documents";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import {
  fetchDocumentOperation,
  publishDocument,
  refreshDocument,
} from "@/documents/document-sync-api";
import { documentQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { MailRequestError } from "@/mail/mail-api";

export function useDocumentAutosync(
  document: Document,
  markdown: string,
  saved: boolean
) {
  const client = useQueryClient();
  const publish = useMutation({
    mutationFn: publishDocument,
    retry: (attempt, error) =>
      attempt < 2 && !(error instanceof MailRequestError && error.status < 500),
    retryDelay: (attempt) => 1000 * 2 ** attempt,
    meta: INLINE_ERRORS,
  });
  const operation = useQuery({
    queryKey: ["documents", document.node.id, "operation", publish.data?.id],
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
  const blocked =
    state === "unknown" ||
    state === "failed" ||
    publish.isError ||
    operation.isError ||
    refresh.isError;
  const send = useEffectEvent((input: PublishDocument) =>
    publish.mutate(input)
  );
  useEffect(() => {
    if (
      !(document.source?.canWrite && draft && saved) ||
      pending ||
      blocked ||
      conflict ||
      markdown !== draft.markdown ||
      publish.variables?.expectedGeneration === draft.generation
    ) {
      return;
    }
    const input: PublishDocument = {
      id: document.node.id,
      expectedGeneration: draft.generation,
      idempotencyKey: `autosync:${draft.revisionId}`,
      bodyWrite: "replace-document",
    };
    const timer = setTimeout(() => send(input), 750);
    return () => clearTimeout(timer);
  }, [
    document,
    draft,
    saved,
    markdown,
    pending,
    blocked,
    conflict,
    publish.variables?.expectedGeneration,
  ]);
  return { publish, operation, refresh, state, pending, conflict };
}
