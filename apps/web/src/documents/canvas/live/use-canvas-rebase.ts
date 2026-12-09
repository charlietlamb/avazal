import type { Document } from "@avazal/schema/documents/documents";
import { canvasMerge } from "@avazal/slack/canvas/canvas-merge";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useEffectEvent, useMemo } from "react";
import { resolveDocumentDraft } from "@/documents/api/document-sync-api";
import { DocumentWriteBlocked } from "@/documents/api/document-write-blocked";
import { fetchDocumentRevision } from "@/documents/api/documents-api";
import { documentKeys, documentQuery } from "@/documents/api/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function useCanvasRebase({
  document,
  live,
  markdown,
  onRebased,
  saved,
}: {
  readonly document: Document;
  readonly live: boolean;
  readonly markdown: string;
  readonly onRebased: (document: Document, expectedMarkdown: string) => void;
  readonly saved: boolean;
}) {
  const client = useQueryClient();
  const draft = document.draft;
  const head = document.node.revisionId;
  const baseId =
    draft !== null && draft.baseRevisionId !== head
      ? draft.baseRevisionId
      : null;
  const base = useQuery({
    queryKey: documentKeys.revision(document.node.id, baseId),
    queryFn:
      baseId === null
        ? skipToken
        : ({ signal }) =>
            fetchDocumentRevision(document.node.id, baseId, signal),
    staleTime: Number.POSITIVE_INFINITY,
    meta: INLINE_ERRORS,
  });
  const baseMarkdown = baseId === null ? undefined : base.data?.markdown;
  const remoteMarkdown = document.markdown;
  const merge = useMemo(
    () =>
      baseMarkdown === undefined
        ? undefined
        : canvasMerge({
            base: baseMarkdown,
            local: markdown,
            remote: remoteMarkdown,
          }),
    [baseMarkdown, markdown, remoteMarkdown]
  );
  const paused =
    baseId !== null &&
    base.isSuccess &&
    (merge === undefined || (merge.overwritten && !live));
  const resolve = useMutation({
    meta: INLINE_ERRORS,
    scope: { id: `document:${document.node.id}` },
    mutationFn: (input: { markdown: string; expectedMarkdown: string }) => {
      if (draft === null || head === null) {
        throw new DocumentWriteBlocked("NoRebaseTarget");
      }
      return resolveDocumentDraft({
        id: document.node.id,
        baseRevisionId: head,
        expectedGeneration: draft.generation,
        markdown: input.markdown,
      });
    },
    onSuccess: (result, input) => {
      client.setQueryData(documentQuery(result.node.id).queryKey, result);
      onRebased(result, input.expectedMarkdown);
    },
  });
  const rebase = useEffectEvent((merged: string) =>
    resolve.mutate({ markdown: merged, expectedMarkdown: markdown })
  );
  const target = merge?.markdown;
  useEffect(() => {
    if (
      target !== undefined &&
      saved &&
      !paused &&
      !resolve.isPending &&
      !resolve.isError
    ) {
      rebase(target);
    }
  }, [target, saved, paused, head, resolve.isPending, resolve.isError]);
  return {
    failed: base.isError || resolve.isError,
    paused,
    retry: () => resolve.reset(),
  };
}
